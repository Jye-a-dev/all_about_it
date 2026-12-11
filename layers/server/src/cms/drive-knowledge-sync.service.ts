import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SyncSource, SyncStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService } from '../redis/redis.service.js';
import type { DrivePillar, DriveSyncStats, ValidatedSkillNode } from './cms.types.js';
import { computeDriveContentHash } from './google-workspace.connector.js';
import {
  assertValidEmbeddingVector,
  KnowledgeEmbeddingService,
  type MarkdownChunk,
} from './knowledge-embedding.service.js';

export interface DriveSyncOptions {
  triggeredById?: string;
  dryRun?: boolean;
  recordSyncLog?: boolean;
  partialScope?: {
    inScopePillars: ReadonlySet<DrivePillar>;
    inScopeSourcePaths: ReadonlySet<string>;
  };
}

interface ExistingChunkSummary {
  source_path: string;
  total_count: bigint;
  embedded_count: bigint;
}

interface PreparedNodeUpdate {
  node: ValidatedSkillNode;
  chunks: MarkdownChunk[];
  vectors: (number[] | null)[];
}

@Injectable()
export class DriveKnowledgeSyncService {
  private readonly logger = new Logger(DriveKnowledgeSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly embeddingService: KnowledgeEmbeddingService,
  ) {}

  async syncDriveNodes(
    nodes: readonly ValidatedSkillNode[],
    options: DriveSyncOptions = {},
  ): Promise<DriveSyncStats> {
    const startedAt = performance.now();
    const dryRun = Boolean(options.dryRun);
    const scannedSourcePaths = new Set(nodes.map((node) => node.sourcePath));

    const [existingNodes, existingChunkSummaries, staleChunkPaths] = await Promise.all([
      this.prisma.skillNode.findMany({
        select: {
          id: true,
          slug: true,
          pillar: true,
          sourcePath: true,
          contentMd: true,
          sourceType: true,
          isAdminEdited: true,
        },
      }),
      this.prisma.$queryRaw<ExistingChunkSummary[]>`
        SELECT
          source_path,
          COUNT(*) AS total_count,
          COUNT(embedding) AS embedded_count
        FROM knowledge_chunks
        GROUP BY source_path
      `,
      this.prisma.knowledgeChunk.findMany({
        select: { sourcePath: true, pillar: true },
        distinct: ['sourcePath'],
      }),
    ]);

    const isSourcePathInDeleteScope = (sourcePath: string, pillar?: string | null): boolean => {
      if (!options.partialScope) {
        return true;
      }
      if (pillar && options.partialScope.inScopePillars.has(pillar as DrivePillar)) {
        return true;
      }
      return options.partialScope.inScopeSourcePaths.has(sourcePath);
    };

    const existingNodeByPath = new Map(
      existingNodes
        .filter((n): n is typeof n & { sourcePath: string } => typeof n.sourcePath === 'string')
        .map((n) => [n.sourcePath, n]),
    );
    const existingNodeBySlug = new Map(existingNodes.map((n) => [n.slug, n]));

    const chunkSummaryByPath = new Map(
      existingChunkSummaries.map((row) => [
        row.source_path,
        {
          total: Number(row.total_count),
          embedded: Number(row.embedded_count),
        },
      ]),
    );

    const deletedSourcePaths = Array.from(
      new Set([
        ...existingNodes
          .filter(
            (n): n is typeof n & { sourcePath: string } =>
              typeof n.sourcePath === 'string' &&
              n.sourceType !== 'MANUAL' &&
              !scannedSourcePaths.has(n.sourcePath) &&
              isSourcePathInDeleteScope(n.sourcePath, n.pillar),
          )
          .map((n) => n.sourcePath),
        ...staleChunkPaths
          .filter(
            (c) =>
              !scannedSourcePaths.has(c.sourcePath) &&
              isSourcePathInDeleteScope(c.sourcePath, c.pillar),
          )
          .map((c) => c.sourcePath),
      ]),
    );

    const embeddingEnabled = this.embeddingService.isEmbeddingEnabled();
    const expectedDimensions = this.embeddingService.getExpectedDimensions();
    const nodesToUpdate: Array<{ node: ValidatedSkillNode; chunks: MarkdownChunk[] }> = [];
    let filesSkippedUnchanged = 0;

    for (const node of nodes) {
      const existing = existingNodeByPath.get(node.sourcePath);
      const chunkSummary = chunkSummaryByPath.get(node.sourcePath);
      const incomingHash = node.contentHash ?? computeDriveContentHash(node.contentMd);
      const existingHash = existing ? computeDriveContentHash(existing.contentMd) : null;

      const hasAllChunks = Boolean(chunkSummary && chunkSummary.total > 0);
      const hasRequiredEmbeddings =
        !embeddingEnabled ||
        (chunkSummary !== undefined && chunkSummary.embedded === chunkSummary.total);

      if (existing && existingHash === incomingHash && hasAllChunks && hasRequiredEmbeddings) {
        filesSkippedUnchanged += 1;
        continue;
      }

      const chunks = this.embeddingService.chunkDocument({
        pillar: node.pillar,
        category: node.category,
        title: node.title,
        contentMd: node.contentMd,
      });

      nodesToUpdate.push({ node, chunks });
    }

    if (dryRun) {
      const chunksPlanned = nodesToUpdate.reduce((sum, item) => sum + item.chunks.length, 0);
      return {
        filesScanned: nodes.length,
        filesUpdated: nodesToUpdate.length,
        filesSkippedUnchanged,
        filesDeleted: deletedSourcePaths.length,
        chunksUpserted: chunksPlanned,
        embeddingsGenerated: 0,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      };
    }

    const preparedUpdates: PreparedNodeUpdate[] = [];
    let embeddingsGenerated = 0;
    const allChunkTexts = nodesToUpdate.flatMap((entry) => entry.chunks.map((c) => c.content));

    if (allChunkTexts.length > 0) {
      const embedResult = await this.embeddingService.generateEmbeddings(allChunkTexts);
      let cursor = 0;

      for (const entry of nodesToUpdate) {
        const vectors: (number[] | null)[] = [];
        for (let i = 0; i < entry.chunks.length; i += 1) {
          if (embedResult.skipped || !embedResult.vectors) {
            vectors.push(null);
          } else {
            const vec = embedResult.vectors[cursor]!;
            assertValidEmbeddingVector(vec, expectedDimensions);
            vectors.push(vec);
            embeddingsGenerated += 1;
          }
          cursor += 1;
        }
        preparedUpdates.push({
          node: entry.node,
          chunks: entry.chunks,
          vectors,
        });
      }
    } else {
      for (const entry of nodesToUpdate) {
        preparedUpdates.push({
          node: entry.node,
          chunks: entry.chunks,
          vectors: [],
        });
      }
    }

    let chunksUpserted = 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.skillNode.deleteMany({
        where: {
          OR: [
            { slug: { startsWith: 'temp-skill-' } },
            { title: { in: ['Temp Root Skill', 'Temp Child Skill'] } },
          ],
        },
      });

      if (deletedSourcePaths.length > 0) {
        await tx.knowledgeChunk.deleteMany({
          where: { sourcePath: { in: deletedSourcePaths } },
        });
        await tx.skillNode.deleteMany({
          where: { sourcePath: { in: deletedSourcePaths } },
        });
      }

      for (const update of preparedUpdates) {
        const { node, chunks, vectors } = update;
        const existingBySlug = existingNodeBySlug.get(node.slug);
        const isEdited = Boolean(existingBySlug?.isAdminEdited);

        let effectiveContentMd = node.contentMd;
        if (isEdited && existingBySlug) {
          effectiveContentMd = existingBySlug.contentMd;
        }

        await tx.skillNode.upsert({
          where: { slug: node.slug },
          create: {
            slug: node.slug,
            pillar: node.pillar,
            category: node.category,
            title: node.title,
            byColor: node.byColor,
            sourcePath: node.sourcePath,
            contentMd: effectiveContentMd,
            sortOrder: node.sortOrder,
            sourceType: 'DRIVE_SYNC',
            isAdminEdited: false,
          },
          update: {
            pillar: node.pillar,
            category: node.category,
            title: node.title,
            byColor: node.byColor,
            sourcePath: node.sourcePath,
            contentMd: effectiveContentMd,
            sortOrder: node.sortOrder,
            ...(isEdited ? { isAdminEdited: true } : {}),
          },
        });

        await tx.knowledgeChunk.deleteMany({
          where: { sourcePath: node.sourcePath },
        });

        for (let i = 0; i < chunks.length; i += 1) {
          const chunk = chunks[i]!;
          const vector = vectors[i] ?? null;

          if (vector) {
            assertValidEmbeddingVector(vector, expectedDimensions);
            const vectorLiteral = `[${vector.join(',')}]`;
            await tx.$executeRaw`
              INSERT INTO knowledge_chunks (
                id,
                source_path,
                pillar,
                category,
                by_color,
                content,
                embedding,
                created_at,
                updated_at
              )
              VALUES (
                gen_random_uuid(),
                ${node.sourcePath},
                ${node.pillar},
                ${node.category},
                ${node.byColor},
                ${chunk.content},
                ${vectorLiteral}::vector,
                NOW(),
                NOW()
              )
            `;
          } else {
            await tx.$executeRaw`
              INSERT INTO knowledge_chunks (
                id,
                source_path,
                pillar,
                category,
                by_color,
                content,
                embedding,
                created_at,
                updated_at
              )
              VALUES (
                gen_random_uuid(),
                ${node.sourcePath},
                ${node.pillar},
                ${node.category},
                ${node.byColor},
                ${chunk.content},
                NULL,
                NOW(),
                NOW()
              )
            `;
          }
          chunksUpserted += 1;
        }
      }

      await this.linkSkillNodeParents(tx);

      if (options.recordSyncLog !== false) {
        const txDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
        await tx.syncLog.create({
          data: {
            source: SyncSource.GOOGLE_DRIVE,
            status: SyncStatus.SUCCESS,
            triggeredById: options.triggeredById ?? null,
            recordsProcessed: nodes.length,
            durationMs: txDurationMs,
          },
        });
      }
    }, { maxWait: 20000, timeout: 120000 });

    await this.refreshSkillsTreeCache();

    return {
      filesScanned: nodes.length,
      filesUpdated: preparedUpdates.length,
      filesSkippedUnchanged,
      filesDeleted: deletedSourcePaths.length,
      chunksUpserted,
      embeddingsGenerated,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
    };
  }

  private async linkSkillNodeParents(tx: Prisma.TransactionClient): Promise<void> {
    const allNodes = await tx.skillNode.findMany({
      where: { sourcePath: { not: null } },
      select: { id: true, sourcePath: true, parentId: true },
    });

    const nodeIdByPathKey = new Map<string, string>();
    for (const node of allNodes) {
      if (!node.sourcePath) {
        continue;
      }
      const normalized = node.sourcePath.replace(/\.(md|txt)$/i, '').toLowerCase();
      nodeIdByPathKey.set(normalized, node.id);
    }

    for (const node of allNodes) {
      if (!node.sourcePath) {
        continue;
      }
      const segments = node.sourcePath.split('/').filter(Boolean);
      if (segments.length <= 3) {
        continue;
      }
      const parentDir = segments.slice(0, -1).join('/').toLowerCase();
      const parentId =
        nodeIdByPathKey.get(parentDir) ??
        nodeIdByPathKey.get(`${parentDir}/index`) ??
        nodeIdByPathKey.get(`${parentDir}/readme`) ??
        null;

      if (parentId && parentId !== node.id && node.parentId !== parentId) {
        await tx.skillNode.update({
          where: { id: node.id },
          data: { parentId },
        });
      }
    }
  }

  private async refreshSkillsTreeCache(): Promise<void> {
    try {
      const skillsTree = await this.prisma.skillNode.findMany({
        orderBy: [{ pillar: 'asc' }, { category: 'asc' }, { sortOrder: 'asc' }],
      });
      await this.redisService.setJson(REDIS_CACHE_KEYS.SKILLS_TREE, skillsTree);
      await this.redisService.delByPrefix?.('skills:tree:nodes:');
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to refresh Redis skills:tree cache (non-fatal): ${reason}`);
    }
  }
}
