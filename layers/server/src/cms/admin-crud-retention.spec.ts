import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, TemplateStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { type TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import type { EnvConfig } from '../config/env.validation.js';
import { SkillsService } from '../modules/skills/skills.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { StacksService } from '../stacks/stacks.service.js';
import { CmsSyncService } from './cms-sync.service.js';
import { DriveKnowledgeSyncService } from './drive-knowledge-sync.service.js';
import { parseTechStackSheet } from './google-sheets.parser.js';

describe('Admin Logs Retention, RememberMe TTL, & Admin CRUD Sync Preservation', () => {
  it('cleanupExpiredSyncLogs deletes SyncLog records older than 30 days', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 7 });
    const prisma = {
      syncLog: { deleteMany },
    } as unknown as PrismaService;
    const service = new CmsSyncService(
      {} as never,
      {} as never,
      prisma,
      {} as never,
      { get: vi.fn() } as unknown as ConfigService<EnvConfig, true>,
      {} as never,
    );

    const before = Date.now();
    const res = await service.cleanupExpiredSyncLogs();
    expect(res).toEqual({ deletedCount: 7 });
    expect(deleteMany).toHaveBeenCalledTimes(1);
    const arg = deleteMany.mock.calls[0]?.[0] as { where: { createdAt: { lt: Date } } };
    const cutoffMs = arg.where.createdAt.lt.getTime();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    expect(before - cutoffMs).toBeGreaterThanOrEqual(thirtyDaysMs - 1000);
    expect(before - cutoffMs).toBeLessThanOrEqual(thirtyDaysMs + 5000);
  });

  it('deleteSyncLogs bulk deletes selected SyncLog UUIDs', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      syncLog: { deleteMany },
    } as unknown as PrismaService;
    const service = new CmsSyncService(
      {} as never,
      {} as never,
      prisma,
      {} as never,
      { get: vi.fn() } as unknown as ConfigService<EnvConfig, true>,
      {} as never,
    );

    const ids = [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ];
    const res = await service.deleteSyncLogs(ids);
    expect(res).toEqual({ deletedCount: 2 });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ids } },
    });
  });

  it('AuthService issues 30d refresh token when rememberMe=true and 24h when rememberMe=false', async () => {
    const jwtSecret = randomBytes(32).toString('hex');
    const jwtService = new JwtService({ secret: jwtSecret });
    const user = {
      id: '33333333-3333-4333-8333-333333333333',
      githubId: null,
      googleId: null,
      username: 'member_one',
      email: 'member@example.com',
      avatarUrl: null,
      role: Role.MEMBER,
      githubAccessTokenEncrypted: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(user),
      },
    } as unknown as PrismaService;
    const configService = {
      get: vi.fn((key: string) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '15m';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const authService = new AuthService(
      prisma,
      {} as RedisService,
      jwtService,
      configService,
      {} as TokenCryptoService,
    );

    const remembered = await authService.loginWithVerifiedEmail('member@example.com', {
      rememberMe: true,
    });
    const decodedRemembered = jwtService.decode<{
      exp: number;
      iat: number;
      rememberMe?: boolean;
    }>(remembered.refreshToken);
    expect(decodedRemembered.rememberMe).toBe(true);
    expect(decodedRemembered.exp - decodedRemembered.iat).toBe(30 * 24 * 60 * 60);

    const sessionOnly = await authService.loginWithVerifiedEmail('member@example.com', {
      rememberMe: false,
    });
    const decodedSession = jwtService.decode<{
      exp: number;
      iat: number;
      rememberMe?: boolean;
    }>(sessionOnly.refreshToken);
    expect(decodedSession.rememberMe).toBe(false);
    expect(decodedSession.exp - decodedSession.iat).toBe(24 * 60 * 60);
  });

  it('SkillsService creates, updates, deletes manual SkillNodes and refreshes Redis skills:tree', async () => {
    const createdNode = {
      id: '44444444-4444-4444-8444-444444444444',
      slug: 'programming-language-python-starter-1-bien',
      pillar: 'Programming_Language',
      category: 'Python',
      title: 'Khai báo biến',
      byColor: null,
      sourcePath: null,
      contentMd: '---\nlevel: "Starter"\ntopic: "Biến"\norder_index: 1\n---\n\n## Mục tiêu bài học\nHiểu biến\n\n## Gợi ý thực hành\nLàm bài tập',
      parentId: null,
      sortOrder: 1,
      sourceType: 'MANUAL',
      isAdminEdited: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const skillNodeUpdate = vi.fn().mockResolvedValue({
      ...createdNode,
      contentMd:
        '---\npillar: "Programming_Language"\nlanguage: "Python"\nlevel: "Starter"\ntopic: "Biến"\norder_index: 1\n---\n\n## Mục tiêu bài học\nHiểu biến mới\n\n## Gợi ý thực hành\nLàm bài tập mới',
      isAdminEdited: true,
    });
    const prisma = {
      skillNode: {
        findUnique: vi.fn().mockResolvedValue(createdNode),
        update: skillNodeUpdate,
        findMany: vi.fn().mockResolvedValue([createdNode]),
      },
    } as unknown as PrismaService;

    const setJsonMock = vi.fn().mockResolvedValue(undefined);
    const redisService = {
      setJson: setJsonMock,
      delByPrefix: vi.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;

    const skillsService = new SkillsService(prisma, redisService);

    await expect(skillsService.createSkillNode()).rejects.toThrow(
      'Danh mục bài học được quản lý tập trung trong Google Drive',
    );
    await expect(skillsService.deleteSkillNode()).rejects.toThrow(
      'Danh mục bài học được quản lý tập trung trong Google Drive',
    );

    const updated = await skillsService.updateSkillNode(createdNode.id, {
      summary: 'Hiểu biến mới',
      practiceNote: 'Làm bài tập mới',
      contentMd: '## Ví dụ\n```python\nx = 1\n```',
    });
    expect(updated.summary).toBe('Hiểu biến mới');
    expect(skillNodeUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: createdNode.id },
        data: expect.objectContaining({
          isAdminEdited: true,
        }) as Record<string, unknown>,
      }),
    );
    expect(setJsonMock).toHaveBeenCalledWith(
      REDIS_CACHE_KEYS.SKILLS_TREE,
      [createdNode],
    );
  });

  it('DriveKnowledgeSyncService preserves MANUAL nodes and isAdminEdited summary/practiceNote during sync', async () => {
    const manualNode = {
      id: '55555555-5555-4555-8555-555555555555',
      slug: 'manual-python-node',
      pillar: 'Programming_Language',
      sourcePath: 'Programming_Language/Python/manual',
      contentMd: '## Mục tiêu bài học\nManual',
      sourceType: 'MANUAL',
      isAdminEdited: true,
    };
    const editedDriveNode = {
      id: '66666666-6666-4666-8666-666666666666',
      slug: 'drive-python-vars',
      pillar: 'Programming_Language',
      sourcePath: 'Programming_Language/Python/lesson1.xlsx/Starter/Vars/01-vars',
      contentMd: '---\nlevel: "Starter"\ntopic: "Vars"\norder_index: 1\n---\n\n## Mục tiêu bài học\nAdmin Custom Goal\n\n## Gợi ý thực hành\nAdmin Custom Practice',
      sourceType: 'DRIVE_SYNC',
      isAdminEdited: true,
    };

    const txSkillNodeUpsert = vi.fn().mockResolvedValue(editedDriveNode);
    const txSkillNodeDeleteMany = vi.fn().mockResolvedValue({ count: 0 });
    const prisma = {
      skillNode: {
        findMany: vi.fn().mockResolvedValue([manualNode, editedDriveNode]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      knowledgeChunk: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          skillNode: {
            deleteMany: txSkillNodeDeleteMany,
            upsert: txSkillNodeUpsert,
            findMany: vi.fn().mockResolvedValue([]),
          },
          knowledgeChunk: {
            deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
          $executeRaw: vi.fn().mockResolvedValue(1),
          syncLog: { create: vi.fn().mockResolvedValue({ id: 'log-1' }) },
        }),
      ),
    } as unknown as PrismaService;

    const redisService = {
      setJson: vi.fn().mockResolvedValue(undefined),
      delByPrefix: vi.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;

    const embeddingService = {
      isEmbeddingEnabled: () => false,
      getExpectedDimensions: () => 768,
      chunkDocument: () => [{ content: 'chunk-1' }],
      generateEmbeddings: vi.fn().mockResolvedValue({ skipped: true, vectors: null }),
    };

    const syncService = new DriveKnowledgeSyncService(
      prisma,
      redisService,
      embeddingService as never,
    );

    await syncService.syncDriveNodes([
      {
        slug: 'drive-python-vars',
        pillar: 'Programming_Language',
        category: 'Python',
        title: 'Variables',
        byColor: null,
        sourcePath: 'Programming_Language/Python/lesson1.xlsx/Starter/Vars/01-vars',
        contentMd: '---\nlevel: "Starter"\ntopic: "Vars"\norder_index: 1\n---\n\n## Mục tiêu bài học\nDrive Goal\n\n## Gợi ý thực hành\nDrive Practice',
        sortOrder: 1,
      },
    ]);

    // Manual node must NOT be in deletedSourcePaths
    expect(txSkillNodeDeleteMany).not.toHaveBeenCalledWith({
      where: {
        sourcePath: {
          in: expect.arrayContaining([manualNode.sourcePath]) as string[],
        },
      },
    });

    // Admin-edited content must be preserved on upsert
    const upsertArg = txSkillNodeUpsert.mock.calls[0]?.[0] as {
      update: { contentMd: string; isAdminEdited?: boolean };
    };
    expect(upsertArg.update.contentMd).toContain('Admin Custom Goal');
    expect(upsertArg.update.contentMd).toContain('Admin Custom Practice');
    expect(upsertArg.update.isAdminEdited).toBe(true);
  });

  it('StacksService saves architectureOverview, whenToUse, whenToAvoid and parseTechStackSheet extracts them', async () => {
    const parsed = parseTechStackSheet('AI', [
      ['Name', 'Language', 'Tổng quan', 'Khi nào nên dùng', 'Khi nào nên tránh'],
      ['FastAPI', 'Python', 'RAG API', 'Cần hỏi đáp tài liệu', 'Đồ án không có AI'],
    ]);
    expect(parsed[0]?.architectureOverview).toBe('RAG API');
    expect(parsed[0]?.whenToUse).toBe('Cần hỏi đáp tài liệu');
    expect(parsed[0]?.whenToAvoid).toBe('Đồ án không có AI');

    const createdRow = {
      id: '77777777-7777-4777-8777-777777777777',
      slug: 'ai-fastapi',
      layer: 'ai',
      name: 'FastAPI',
      language: 'Python',
      repoUrl: null,
      defaultPort: 3100,
      byColor: null,
      archType: null,
      scaleTags: [],
      ratingScore: 9,
      stars: 0,
      lastCommitAt: null,
      isStale: false,
      architectureOverview: 'RAG API',
      whenToUse: 'Cần hỏi đáp tài liệu',
      whenToAvoid: 'Đồ án không có AI',
      sourceType: 'MANUAL',
      isAdminEdited: true,
      status: TemplateStatus.APPROVED,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const techStackUpdate = vi.fn().mockResolvedValue(createdRow);
    const prisma = {
      techStack: {
        findUnique: vi.fn().mockResolvedValue(createdRow),
        update: techStackUpdate,
      },
    } as unknown as PrismaService;
    const redisDel = vi.fn().mockResolvedValue(undefined);
    const redisService = {
      del: redisDel,
      delByPrefix: vi.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;

    const stacksService = new StacksService(prisma, redisService);
    await expect(stacksService.create()).rejects.toThrow(
      'Danh mục Framework được quản lý tập trung trong Google Sheets',
    );
    await expect(stacksService.softDelete()).rejects.toThrow(
      'Danh mục Framework được quản lý tập trung trong Google Sheets',
    );

    const updated = await stacksService.update(createdRow.id, {
      architectureOverview: 'RAG API',
      whenToUse: 'Cần hỏi đáp tài liệu',
      whenToAvoid: 'Đồ án không có AI',
      detailNotes: 'Cần pgvector',
    });
    expect(updated.architectureOverview).toBe('RAG API');
    expect(techStackUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: createdRow.id },
        data: expect.objectContaining({
          isAdminEdited: true,
        }) as Record<string, unknown>,
      }),
    );
    expect(redisDel).toHaveBeenCalledWith(
      REDIS_CACHE_KEYS.TEMPLATES_APPROVED,
      REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
    );
  });
});
