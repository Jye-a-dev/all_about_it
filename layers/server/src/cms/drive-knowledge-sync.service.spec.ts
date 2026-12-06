import { SyncSource, SyncStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import type { ValidatedSkillNode } from './cms.types.js';
import { DriveKnowledgeSyncService } from './drive-knowledge-sync.service.js';
import { computeDriveContentHash } from './google-workspace.connector.js';
import type { KnowledgeEmbeddingService } from './knowledge-embedding.service.js';

describe('DriveKnowledgeSyncService', () => {
  it('skips calling Embedding API when contentHash is unchanged and chunks exist', async () => {
    const contentMd = '# NestJS\nUnchanged content';
    const node: ValidatedSkillNode = {
      slug: 'knowledge-backend-nestjs',
      pillar: 'Knowledge',
      category: 'Backend',
      title: 'NestJS',
      byColor: '#EF4444',
      sourcePath: 'Knowledge/Backend/NestJS.md',
      contentMd,
      contentHash: computeDriveContentHash(contentMd),
      sortOrder: 1,
    };

    const tx = {
      skillNode: {
        upsert: vi.fn(),
        deleteMany: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      knowledgeChunk: {
        deleteMany: vi.fn(),
      },
      $executeRaw: vi.fn(),
      syncLog: { create: vi.fn() },
    };

    const prisma = {
      skillNode: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 'node-1',
              slug: node.slug,
              sourcePath: node.sourcePath,
              contentMd,
            },
          ])
          .mockResolvedValueOnce([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([
        {
          source_path: node.sourcePath,
          total_count: BigInt(1),
          embedded_count: BigInt(1),
        },
      ]),
      knowledgeChunk: {
        findMany: vi.fn().mockResolvedValue([{ sourcePath: node.sourcePath }]),
      },
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const redisService = { setJson: vi.fn() } as unknown as RedisService;
    const generateEmbeddingsSpy = vi.fn();
    const embeddingService = {
      isEmbeddingEnabled: () => true,
      getExpectedDimensions: () => 768,
      chunkDocument: vi.fn(),
      generateEmbeddings: generateEmbeddingsSpy,
    } as unknown as KnowledgeEmbeddingService;

    const service = new DriveKnowledgeSyncService(prisma, redisService, embeddingService);
    const stats = await service.syncDriveNodes([node], { triggeredById: 'admin-1' });

    expect(generateEmbeddingsSpy).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(stats.filesScanned).toBe(1);
    expect(stats.filesSkippedUnchanged).toBe(1);
    expect(stats.filesUpdated).toBe(0);
    expect(stats.filesDeleted).toBe(0);
    expect(tx.syncLog.create).toHaveBeenCalledTimes(1);
    const logCall = tx.syncLog.create.mock.calls[0]?.[0] as {
      data: { source: SyncSource; status: SyncStatus };
    };
    expect(logCall.data).toMatchObject({
      source: SyncSource.GOOGLE_DRIVE,
      status: SyncStatus.SUCCESS,
    });
  });

  it('deletes stale knowledge_chunks and skill_nodes when files are removed from Drive', async () => {
    const tx = {
      skillNode: {
        upsert: vi.fn(),
        deleteMany: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      knowledgeChunk: {
        deleteMany: vi.fn(),
      },
      $executeRaw: vi.fn(),
      syncLog: { create: vi.fn() },
    };

    const prisma = {
      skillNode: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 'node-old',
              slug: 'knowledge-old-doc',
              sourcePath: 'Knowledge/Old/Doc.md',
              contentMd: '# Old',
            },
          ])
          .mockResolvedValueOnce([]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      knowledgeChunk: {
        findMany: vi.fn().mockResolvedValue([{ sourcePath: 'Knowledge/Old/Doc.md' }]),
      },
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const redisService = { setJson: vi.fn() } as unknown as RedisService;
    const embeddingService = {
      isEmbeddingEnabled: () => false,
      getExpectedDimensions: () => 768,
      chunkDocument: vi.fn(),
      generateEmbeddings: vi.fn(),
    } as unknown as KnowledgeEmbeddingService;

    const service = new DriveKnowledgeSyncService(prisma, redisService, embeddingService);
    const stats = await service.syncDriveNodes([], { triggeredById: 'admin-1' });

    expect(stats.filesDeleted).toBe(1);
    expect(tx.knowledgeChunk.deleteMany).toHaveBeenCalledWith({
      where: { sourcePath: { in: ['Knowledge/Old/Doc.md'] } },
    });
    expect(tx.skillNode.deleteMany).toHaveBeenCalledWith({
      where: { sourcePath: { in: ['Knowledge/Old/Doc.md'] } },
    });
  });
});
