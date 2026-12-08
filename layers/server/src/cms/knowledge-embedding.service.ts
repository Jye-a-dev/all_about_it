import { createHash } from 'node:crypto';
import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.validation.js';

export interface MarkdownChunk {
  chunkIndex: number;
  content: string;
  chunkHash: string;
}

export interface ChunkMarkdownInput {
  pillar: string;
  category: string;
  title: string;
  contentMd: string;
  chunkSize?: number;
  chunkOverlap?: number;
}

export interface EmbeddingGenerationResult {
  vectors: number[][] | null;
  skipped: boolean;
}

interface GeminiBatchEmbedResponse {
  embeddings?: Array<{ values?: number[] }>;
}

interface OpenAiEmbedResponse {
  data?: Array<{ embedding?: number[]; index?: number }>;
}

const DEFAULT_BATCH_SIZE = 25;
const MAX_RATE_LIMIT_RETRIES = 3;

export function assertValidEmbeddingVector(
  vector: readonly number[],
  expectedDimensions: number,
): void {
  if (!Array.isArray(vector) || vector.length !== expectedDimensions) {
    throw new InternalServerErrorException(
      `Embedding dimension mismatch: expected ${expectedDimensions}, got ${Array.isArray(vector) ? vector.length : 'invalid'}`,
    );
  }
  for (let i = 0; i < vector.length; i += 1) {
    if (!Number.isFinite(vector[i])) {
      throw new InternalServerErrorException(
        `Embedding vector contains non-finite value at index ${i}`,
      );
    }
  }
}

export function stripYamlFrontmatter(contentMd: string): string {
  return contentMd.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n)?/, '').trim();
}

export function chunkMarkdownDocument(input: ChunkMarkdownInput): MarkdownChunk[] {
  const chunkSize = Math.max(100, input.chunkSize ?? 1000);
  const rawOverlap = Math.max(0, input.chunkOverlap ?? 150);
  const chunkOverlap = Math.min(rawOverlap, Math.floor(chunkSize / 2));

  const body = stripYamlFrontmatter(input.contentMd).replace(/\r\n/g, '\n');
  if (!body) {
    return [];
  }

  const sections = splitIntoHeadingSections(body);
  const chunks: MarkdownChunk[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const breadcrumb = section.heading
      ? `[${input.pillar} > ${input.category} > ${input.title} > ${section.heading}]`
      : `[${input.pillar} > ${input.category} > ${input.title}]`;

    const fullSectionText = section.text ? `${breadcrumb}\n${section.text}` : breadcrumb;
    if (fullSectionText.length <= chunkSize) {
      chunks.push(buildChunk(chunkIndex, fullSectionText));
      chunkIndex += 1;
      continue;
    }

    const maxBodyLength = Math.max(50, chunkSize - breadcrumb.length - 1);
    const bodyPieces = splitTextWithOverlap(section.text, maxBodyLength, chunkOverlap);

    for (const piece of bodyPieces) {
      const content = `${breadcrumb}\n${piece}`;
      chunks.push(buildChunk(chunkIndex, content));
      chunkIndex += 1;
    }
  }

  return chunks;
}

function buildChunk(chunkIndex: number, content: string): MarkdownChunk {
  const chunkHash = createHash('sha256').update(content).digest('hex');
  return { chunkIndex, content, chunkHash };
}

function splitIntoHeadingSections(
  body: string,
): Array<{ heading: string | null; text: string }> {
  const lines = body.split('\n');
  const sections: Array<{ heading: string | null; text: string }> = [];
  const headingStack: Array<{ level: number; text: string }> = [];
  let currentLines: string[] = [];
  let currentHeading: string | null = null;

  const flushSection = () => {
    const joined = currentLines.join('\n').trim();
    if (joined.length > 0) {
      sections.push({ heading: currentHeading, text: joined });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (headingMatch?.[1] && headingMatch[2]) {
      flushSection();
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      while (
        headingStack.length > 0 &&
        headingStack[headingStack.length - 1]!.level >= level
      ) {
        headingStack.pop();
      }
      headingStack.push({ level, text: headingText });
      currentHeading = headingStack.map((item) => item.text).join(' > ');
      currentLines.push(line);
      continue;
    }
    currentLines.push(line);
  }

  flushSection();
  return sections;
}

function splitTextWithOverlap(
  text: string,
  maxLength: number,
  overlap: number,
): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const pieces: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxLength) {
      if (current) {
        pieces.push(current);
        current = '';
      }
      pieces.push(...splitLongSegment(paragraph, maxLength, overlap));
      continue;
    }

    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length <= maxLength) {
      current = candidate;
    } else {
      pieces.push(current);
      if (overlap > 0 && current.length > overlap) {
        const tail = current.slice(-overlap).trimStart();
        const withOverlap = tail ? `${tail}\n\n${paragraph}` : paragraph;
        current = withOverlap.length <= maxLength ? withOverlap : paragraph;
      } else {
        current = paragraph;
      }
    }
  }

  if (current) {
    pieces.push(current);
  }

  return pieces;
}

function splitLongSegment(
  segment: string,
  maxLength: number,
  overlap: number,
): string[] {
  const result: string[] = [];
  const step = Math.max(1, maxLength - overlap);
  let start = 0;

  while (start < segment.length) {
    const end = Math.min(segment.length, start + maxLength);
    const slice = segment.slice(start, end).trim();
    if (slice) {
      result.push(slice);
    }
    if (end >= segment.length) {
      break;
    }
    start += step;
  }

  return result;
}

@Injectable()
export class KnowledgeEmbeddingService {
  private readonly logger = new Logger(KnowledgeEmbeddingService.name);

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  chunkDocument(input: Omit<ChunkMarkdownInput, 'chunkSize' | 'chunkOverlap'>): MarkdownChunk[] {
    const chunkSize = this.configService.get('EMBEDDING_CHUNK_SIZE', { infer: true });
    const chunkOverlap = this.configService.get('EMBEDDING_CHUNK_OVERLAP', { infer: true });
    return chunkMarkdownDocument({
      ...input,
      chunkSize,
      chunkOverlap,
    });
  }

  getExpectedDimensions(): number {
    return this.configService.get('EMBEDDING_DIMENSIONS', { infer: true });
  }

  isEmbeddingEnabled(): boolean {
    const provider = this.configService.get('EMBEDDING_PROVIDER', { infer: true });
    if (provider === 'disabled') {
      return false;
    }
    const apiKey = this.resolveApiKey();
    return apiKey.length > 0;
  }

  async generateEmbeddings(texts: readonly string[]): Promise<EmbeddingGenerationResult> {
    if (texts.length === 0) {
      return { vectors: [], skipped: false };
    }

    const provider = this.configService.get('EMBEDDING_PROVIDER', { infer: true });
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    const model = this.configService.get('EMBEDDING_MODEL', { infer: true });
    const dimensions = this.getExpectedDimensions();
    const apiKey = this.resolveApiKey();

    if (provider === 'disabled') {
      this.logger.warn('EMBEDDING_PROVIDER=disabled; skipping vector embedding generation.');
      return { vectors: null, skipped: true };
    }

    if (!apiKey) {
      if (nodeEnv !== 'production') {
        this.logger.warn(
          'EMBEDDING_API_KEY/LLM_API_KEY is empty in non-production mode; syncing skill_nodes with skipEmbedding=true.',
        );
        return { vectors: null, skipped: true };
      }
      throw new InternalServerErrorException(
        'EMBEDDING_API_KEY (or LLM_API_KEY) is required in production',
      );
    }

    const allVectors: number[][] = [];
    for (let i = 0; i < texts.length; i += DEFAULT_BATCH_SIZE) {
      const batch = texts.slice(i, i + DEFAULT_BATCH_SIZE);
      const batchVectors =
        provider === 'openai'
          ? await this.embedWithOpenAi(batch, model, dimensions, apiKey)
          : await this.embedWithGemini(batch, model, dimensions, apiKey);

      for (const vec of batchVectors) {
        assertValidEmbeddingVector(vec, dimensions);
        allVectors.push(vec);
      }
    }

    return { vectors: allVectors, skipped: false };
  }

  private resolveApiKey(): string {
    const primary = this.configService.get('EMBEDDING_API_KEY', { infer: true })?.trim() ?? '';
    if (primary) {
      return primary;
    }
    return this.configService.get('LLM_API_KEY', { infer: true })?.trim() ?? '';
  }

  private async embedWithGemini(
    batch: readonly string[],
    model: string,
    dimensions: number,
    apiKey: string,
  ): Promise<number[][]> {
    const cleanModel = model.replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:batchEmbedContents`;
    const body = {
      requests: batch.map((text) => ({
        model: `models/${cleanModel}`,
        content: { parts: [{ text }] },
        outputDimensionality: dimensions,
      })),
    };

    const data = await this.fetchWithRetry<GeminiBatchEmbedResponse>(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });

    const embeddings = data.embeddings ?? [];
    if (embeddings.length !== batch.length) {
      throw new InternalServerErrorException(
        `Gemini batchEmbedContents count mismatch: expected ${batch.length}, got ${embeddings.length}`,
      );
    }
    return embeddings.map((item) => item.values ?? []);
  }

  private async embedWithOpenAi(
    batch: readonly string[],
    model: string,
    dimensions: number,
    apiKey: string,
  ): Promise<number[][]> {
    const url = 'https://api.openai.com/v1/embeddings';
    const data = await this.fetchWithRetry<OpenAiEmbedResponse>(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: batch,
        dimensions,
      }),
    });

    const items = [...(data.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (items.length !== batch.length) {
      throw new InternalServerErrorException(
        `OpenAI embeddings count mismatch: expected ${batch.length}, got ${items.length}`,
      );
    }
    return items.map((item) => item.embedding ?? []);
  }

  private async fetchWithRetry<T>(url: string, init: RequestInit): Promise<T> {
    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      const response = await fetch(url, init);
      if (response.ok) {
        return (await response.json()) as T;
      }

      const retryable = response.status === 429 || response.status === 503;
      if (retryable && attempt < MAX_RATE_LIMIT_RETRIES) {
        const delayMs = 250 * 2 ** attempt;
        this.logger.warn(
          `Embedding provider returned ${response.status}; retrying in ${delayMs}ms (attempt ${attempt + 1}/${MAX_RATE_LIMIT_RETRIES})`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      throw new InternalServerErrorException(
        `Embedding provider request failed with HTTP ${response.status}`,
      );
    }

    throw new InternalServerErrorException('Embedding provider retry budget exhausted');
  }
}
