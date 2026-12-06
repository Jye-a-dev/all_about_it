import type { ConfigService } from '@nestjs/config';
import { InternalServerErrorException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import {
  assertValidEmbeddingVector,
  chunkMarkdownDocument,
  KnowledgeEmbeddingService,
} from './knowledge-embedding.service.js';

function createConfigService(overrides: Partial<Record<string, unknown>> = {}) {
  const defaults: Record<string, unknown> = {
    NODE_ENV: 'development',
    EMBEDDING_PROVIDER: 'gemini',
    EMBEDDING_API_KEY: 'test-key-not-real',
    LLM_API_KEY: '',
    EMBEDDING_MODEL: 'text-embedding-004',
    EMBEDDING_DIMENSIONS: 768,
    EMBEDDING_CHUNK_SIZE: 1000,
    EMBEDDING_CHUNK_OVERLAP: 150,
    ...overrides,
  };
  return {
    get: (key: string) => defaults[key],
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('KnowledgeEmbeddingService & chunkMarkdownDocument', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('splits markdown by heading boundaries, strips frontmatter, and preserves breadcrumb context', () => {
    const md = [
      '---',
      'by_color: "#3178C6"',
      'order: 2',
      '---',
      '# Overview',
      'NestJS uses modular architecture.',
      '',
      '## Guards',
      'AuthGuard protects routes using JWT.',
      '',
      '### RolesGuard',
      'Checks @Roles(Role.ADMIN).',
    ].join('\n');

    const chunks = chunkMarkdownDocument({
      pillar: 'Knowledge',
      category: 'Backend',
      title: 'NestJS Auth',
      contentMd: md,
      chunkSize: 500,
      chunkOverlap: 50,
    });

    expect(chunks).toHaveLength(3);
    expect(chunks[0]?.chunkIndex).toBe(0);
    expect(chunks[0]?.content).toContain('[Knowledge > Backend > NestJS Auth > Overview]');
    expect(chunks[0]?.content).not.toContain('by_color');
    expect(chunks[1]?.chunkIndex).toBe(1);
    expect(chunks[1]?.content).toContain('[Knowledge > Backend > NestJS Auth > Overview > Guards]');
    expect(chunks[2]?.chunkIndex).toBe(2);
    expect(chunks[2]?.content).toContain(
      '[Knowledge > Backend > NestJS Auth > Overview > Guards > RolesGuard]',
    );
    expect(chunks[0]?.chunkHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('splits oversized sections within chunkSize while keeping breadcrumb prefix', () => {
    const longParagraph = 'A'.repeat(160);
    const md = `## Long Section\n${longParagraph}\n\n${longParagraph}\n\n${longParagraph}`;

    const chunks = chunkMarkdownDocument({
      pillar: 'Programming_Language',
      category: 'TypeScript',
      title: 'Generics',
      contentMd: md,
      chunkSize: 280,
      chunkOverlap: 40,
    });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(280);
      expect(chunk.content.startsWith('[Programming_Language > TypeScript > Generics > Long Section]')).toBe(
        true,
      );
    }
  });

  it('rejects embedding vectors with mismatched dimensions or non-finite values', () => {
    expect(() => assertValidEmbeddingVector([0.1, 0.2], 768)).toThrow(
      InternalServerErrorException,
    );
    expect(() =>
      assertValidEmbeddingVector([0.1, Number.NaN, 0.3], 3),
    ).toThrow(InternalServerErrorException);
  });

  it('returns skipEmbedding=true when EMBEDDING_API_KEY is empty in development', async () => {
    const service = new KnowledgeEmbeddingService(
      createConfigService({ NODE_ENV: 'development', EMBEDDING_API_KEY: '', LLM_API_KEY: '' }),
    );
    const result = await service.generateEmbeddings(['hello world']);
    expect(result).toEqual({ vectors: null, skipped: true });
  });

  it('throws when provider returns vector with wrong dimension', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            embeddings: [{ values: [0.1, 0.2, 0.3] }],
          }),
      }),
    );

    const service = new KnowledgeEmbeddingService(
      createConfigService({ EMBEDDING_DIMENSIONS: 768 }),
    );
    await expect(service.generateEmbeddings(['chunk-1'])).rejects.toThrow(
      /Embedding dimension mismatch/,
    );
  });

  it('retries on 429 rate limit and validates exact dimensions', async () => {
    const validVec = Array.from({ length: 4 }, (_, i) => (i + 1) * 0.1);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            embeddings: [{ values: validVec }],
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const service = new KnowledgeEmbeddingService(
      createConfigService({ EMBEDDING_DIMENSIONS: 4 }),
    );
    const result = await service.generateEmbeddings(['chunk-1']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ vectors: [validVec], skipped: false });
  });
});
