import { BadGatewayException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { SyncSource, SyncStatus } from '@prisma/client';
import type { Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CmsSyncJobData } from '../queue/queue.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { CmsSyncService } from './cms-sync.service.js';
import type { CmsValidatorService } from './cms-validator.service.js';
import type { RawCmsExtraction, ValidatedRegistryPayload } from './cms.types.js';
import type { GoogleWorkspaceConnector } from './google-workspace.connector.js';

function createSamplePayload(): ValidatedRegistryPayload {
  return {
    version: '1.0.0',
    generatedAt: '2026-12-11T00:00:00.000Z',
    techStacks: [
      {
        slug: 'web-nextjs',
        layer: 'Web',
        name: 'Next.js',
        language: 'TypeScript',
        repoUrl: 'https://github.com/vercel/next.js',
        defaultPort: 5000,
        byColor: 'Blue',
        archType: 'SSR',
        scaleTags: ['Solo', 'Start Up'],
        ratingScore: 9.5,
        comment: null,
      },
      {
        slug: 'server-nestjs',
        layer: 'Server',
        name: 'NestJS',
        language: 'TypeScript',
        repoUrl: 'https://github.com/nestjs/nest',
        defaultPort: 3000,
        byColor: 'Red',
        archType: 'Modular Monolith',
        scaleTags: ['Start Up'],
        ratingScore: 9.0,
        comment: null,
      },
    ],
    combinations: [
      {
        slug: 'combo-saas',
        field: 'Web',
        name: 'SaaS Core',
        explain: 'Next.js + NestJS',
        formula: 'Next.js + NestJS',
        scale: 'Start Up',
        startUp: 'Yes',
        damh: 'Yes',
        datn: 'Yes',
      },
    ],
    note: { colors: [], terms: [] },
    tutorial: [],
    calculator: [],
    skillsTree: [
      {
        slug: 'knowledge-clean-arch',
        pillar: 'Knowledge',
        category: 'Architecture',
        title: 'Clean Architecture',
        byColor: 'Blue',
        sourcePath: 'Knowledge/Architecture/Clean.md',
        contentMd: '# Clean Architecture',
        sortOrder: 1,
      },
    ],
  };
}

describe('CmsSyncService (Diff Preview & Transaction Resilience)', () => {
  const emptyExtraction = {} as RawCmsExtraction;

  it('computes diff (added/changed/removed) on dryRun: true without writing to DB or Redis', async () => {
    const payload = createSamplePayload();
    const connector = {
      fetchAll: vi.fn().mockResolvedValue(emptyExtraction),
    } as unknown as GoogleWorkspaceConnector;
    const validator = {
      validateAndNormalize: vi.fn().mockReturnValue(payload),
    } as unknown as CmsValidatorService;

    const transactionMock = vi.fn();
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([
          {
            slug: 'web-nextjs',
            layer: 'Web',
            name: 'Next.js',
            language: 'TypeScript',
            repoUrl: 'https://github.com/vercel/next.js',
            defaultPort: 5000,
            byColor: 'Blue',
            archType: 'CSR', // changed from CSR -> SSR
            scaleTags: ['Solo', 'Start Up'],
            ratingScore: 9.5,
          },
          {
            slug: 'legacy-express',
            layer: 'Server',
            name: 'Express',
            language: 'JavaScript',
            repoUrl: null,
            defaultPort: 3000,
            byColor: null,
            archType: null,
            scaleTags: [],
            ratingScore: 7.0,
          },
        ]),
      },
      skillNode: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn().mockResolvedValue({}),
      },
      registrySnapshot: {
        findFirst: vi.fn().mockResolvedValue({
          rawPayloadJson: {
            combinations: [
              {
                slug: 'combo-saas',
                field: 'Web',
                name: 'SaaS Core',
                explain: 'Next.js + NestJS',
                formula: 'Next.js + NestJS',
                scale: 'Start Up',
                startUp: 'Yes',
                damh: 'Yes',
                datn: 'Yes',
              },
            ],
          },
        }),
      },
      $transaction: transactionMock,
    } as unknown as PrismaService;

    const setJsonMock = vi.fn();
    const redisService = { setJson: setJsonMock } as unknown as RedisService;
    const configService = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<EnvConfig, true>;
    const queue = {} as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      validator,
      prisma,
      redisService,
      configService,
      queue,
    );

    const result = await service.syncAll({ dryRun: true, source: 'all' });

    expect(result.dryRun).toBe(true);
    expect(result.snapshotId).toBeNull();
    expect(transactionMock).not.toHaveBeenCalled();
    expect(setJsonMock).not.toHaveBeenCalled();

    expect(result.diff).toBeDefined();
    expect(result.diff?.summary).toEqual({
      addedCount: 2, // server-nestjs + knowledge-clean-arch
      changedCount: 1, // web-nextjs (archType CSR -> SSR)
      removedCount: 1, // legacy-express
      unchangedCount: 1, // combo-saas
    });
    expect(result.diff?.added.map((a) => a.slug)).toEqual(['server-nestjs', 'knowledge-clean-arch']);
    expect(result.diff?.changed[0]).toMatchObject({
      entityType: 'TechStack',
      slug: 'web-nextjs',
      changes: [{ field: 'archType', oldValue: 'CSR', newValue: 'SSR' }],
    });
    expect(result.diff?.removed[0]).toMatchObject({
      entityType: 'TechStack',
      slug: 'legacy-express',
    });
  });

  it('commits data inside $transaction with extended timeout when dryRun: false', async () => {
    const payload = createSamplePayload();
    const connector = {
      fetchAll: vi.fn().mockResolvedValue(emptyExtraction),
    } as unknown as GoogleWorkspaceConnector;
    const validator = {
      validateAndNormalize: vi.fn().mockReturnValue(payload),
    } as unknown as CmsValidatorService;

    const txClient = {
      registrySnapshot: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        upsert: vi.fn().mockResolvedValue({ id: 'snap-123' }),
      },
      techStack: {
        upsert: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      skillNode: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      syncLog: {
        create: vi.fn().mockResolvedValue({ id: 'log-1' }),
      },
    };

    const transactionMock = vi.fn(
      async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
    );

    const prisma = {
      techStack: { findMany: vi.fn().mockResolvedValue([]) },
      skillNode: { findMany: vi.fn().mockResolvedValue([]) },
      registrySnapshot: { findFirst: vi.fn().mockResolvedValue(null) },
      $transaction: transactionMock,
    } as unknown as PrismaService;

    const setJsonMock = vi.fn().mockResolvedValue(undefined);
    const redisService = {
      setJson: setJsonMock,
      delByPrefix: vi.fn().mockResolvedValue(0),
    } as unknown as RedisService;
    const configService = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<EnvConfig, true>;
    const queue = {} as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      validator,
      prisma,
      redisService,
      configService,
      queue,
    );

    const result = await service.syncAll({ dryRun: false, triggeredById: 'admin-1' });

    expect(result.dryRun).toBe(false);
    expect(result.snapshotId).toBe('snap-123');
    expect(transactionMock).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 20000,
      timeout: 120000,
    });
    expect(txClient.techStack.upsert).toHaveBeenCalledTimes(2);
    expect(txClient.skillNode.upsert).toHaveBeenCalledTimes(1);
    expect(setJsonMock).toHaveBeenCalledTimes(3);
  });

  it('records FAILED SyncLog and throws BadGatewayException on unexpected sync error', async () => {
    const connector = {
      fetchAll: vi.fn().mockRejectedValue(new Error('Transaction already closed (P2028)')),
    } as unknown as GoogleWorkspaceConnector;
    const validator = {} as CmsValidatorService;
    const createLogMock = vi.fn().mockResolvedValue({ id: 'log-err' });
    const prisma = {
      syncLog: { create: createLogMock },
    } as unknown as PrismaService;
    const redisService = {} as RedisService;
    const configService = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<EnvConfig, true>;
    const queue = {} as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      validator,
      prisma,
      redisService,
      configService,
      queue,
    );

    await expect(service.syncAll({ dryRun: false, triggeredById: 'admin-1' })).rejects.toThrow(
      BadGatewayException,
    );
    expect(createLogMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: SyncSource.GOOGLE_SHEETS,
        status: SyncStatus.FAILED,
        triggeredById: 'admin-1',
      }) as unknown,
    });
  });

  it('startBackgroundLiveSync returns syncLogId immediately with RUNNING status and updates SyncLog to SUCCESS on completion', async () => {
    const payload = createSamplePayload();
    const connector = {
      fetchAll: vi.fn().mockResolvedValue(emptyExtraction),
    } as unknown as GoogleWorkspaceConnector;
    const validator = {
      validateAndNormalize: vi.fn().mockReturnValue(payload),
    } as unknown as CmsValidatorService;

    const createLogMock = vi.fn().mockResolvedValue({ id: 'bg-log-1' });
    const updateLogMock = vi.fn().mockResolvedValue({ id: 'bg-log-1', status: SyncStatus.SUCCESS });
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      skillNode: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn().mockResolvedValue({}),
      },
      registrySnapshot: {
        findFirst: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        upsert: vi.fn().mockResolvedValue({ id: 'snap-bg-1' }),
      },
      syncLog: {
        create: createLogMock,
        update: updateLogMock,
      },
      $transaction: vi.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    } as unknown as PrismaService;

    const redisService = {
      setJson: vi.fn().mockResolvedValue(undefined),
      delByPrefix: vi.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;
    const configService = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<EnvConfig, true>;
    const queue = {} as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      validator,
      prisma,
      redisService,
      configService,
      queue,
    );

    const accepted = await service.startBackgroundLiveSync({
      triggeredById: 'admin-1',
      source: 'all',
    });

    expect(accepted).toEqual({
      syncLogId: 'bg-log-1',
      status: SyncStatus.RUNNING,
      dryRun: false,
    });
    expect(createLogMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: SyncSource.GOOGLE_SHEETS,
        status: SyncStatus.RUNNING,
        triggeredById: 'admin-1',
      }) as unknown,
    });

    // Wait for background task microtasks to settle
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(updateLogMock).toHaveBeenCalledWith({
      where: { id: 'bg-log-1' },
      data: expect.objectContaining({
        status: SyncStatus.SUCCESS,
        snapshotId: 'snap-bg-1',
        recordsProcessed: 4,
      }) as unknown,
    });
  });

  it('scopes diff and deactivation strictly to selected sheetTabs and driveFileIds during partial sync', async () => {
    const partialPayload: ValidatedRegistryPayload = {
      version: '1.0.0',
      generatedAt: '2026-12-11T00:00:00.000Z',
      techStacks: [
        {
          slug: 'client-react',
          layer: 'client',
          name: 'React',
          language: 'TypeScript',
          repoUrl: 'https://github.com/facebook/react',
          defaultPort: 5000,
          byColor: 'Blue',
          archType: 'SPA',
          scaleTags: ['Start Up'],
          ratingScore: 9.5,
          comment: null,
        },
      ],
      combinations: [],
      note: { colors: [], terms: [] },
      tutorial: [],
      calculator: [],
      skillsTree: [
        {
          slug: 'knowledge-clean-arch',
          pillar: 'Knowledge',
          category: 'Architecture',
          title: 'Clean Architecture',
          byColor: 'Blue',
          sourcePath: 'Knowledge/Architecture/Clean.md',
          contentMd: '# Clean Architecture',
          sortOrder: 1,
        },
      ],
    };

    const fetchAllMock = vi.fn().mockResolvedValue(emptyExtraction);
    const connector = {
      fetchAll: fetchAllMock,
    } as unknown as GoogleWorkspaceConnector;
    const validator = {
      validateAndNormalize: vi.fn().mockReturnValue(partialPayload),
    } as unknown as CmsValidatorService;

    const techStackUpdateManyMock = vi.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([
          {
            slug: 'client-legacy',
            layer: 'client',
            name: 'Legacy Client',
            language: 'JavaScript',
            repoUrl: null,
            defaultPort: 5000,
            byColor: null,
            archType: null,
            scaleTags: [],
            ratingScore: 5.0,
          },
          {
            slug: 'server-express',
            layer: 'server',
            name: 'Express',
            language: 'JavaScript',
            repoUrl: null,
            defaultPort: 3000,
            byColor: null,
            archType: null,
            scaleTags: [],
            ratingScore: 7.0,
          },
        ]),
        upsert: vi.fn().mockResolvedValue({}),
        updateMany: techStackUpdateManyMock,
      },
      skillNode: {
        findMany: vi.fn().mockResolvedValue([
          {
            slug: 'knowledge-clean-arch',
            pillar: 'Knowledge',
            category: 'Architecture',
            title: 'Clean Architecture',
            byColor: 'Blue',
            sourcePath: 'Knowledge/Architecture/Clean.md',
            contentMd: '# Clean Architecture',
            sortOrder: 1,
          },
          {
            slug: 'proglang-rust-intro',
            pillar: 'Programming_Language',
            category: 'Rust',
            title: 'Rust Intro',
            byColor: 'Orange',
            sourcePath: 'Programming_Language/Rust/Intro.md',
            contentMd: '# Rust',
            sortOrder: 1,
          },
        ]),
        upsert: vi.fn().mockResolvedValue({}),
      },
      registrySnapshot: {
        findFirst: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        upsert: vi.fn().mockResolvedValue({ id: 'snap-partial-1' }),
      },
      syncLog: {
        create: vi.fn().mockResolvedValue({ id: 'log-partial-1' }),
      },
      $transaction: vi.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    } as unknown as PrismaService;

    const redisService = {
      setJson: vi.fn().mockResolvedValue(undefined),
      delByPrefix: vi.fn().mockResolvedValue(undefined),
    } as unknown as RedisService;
    const configService = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<EnvConfig, true>;
    const queue = {} as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      validator,
      prisma,
      redisService,
      configService,
      queue,
    );

    const dryResult = await service.syncAll({
      dryRun: true,
      sheetTabs: ['Client'],
      driveFolderKeys: [],
      driveFileIds: ['file-clean-arch'],
    });

    expect(fetchAllMock).toHaveBeenCalledWith(
      expect.any(Object),
      {
        sheetTabs: ['Client'],
        driveFolderKeys: [],
        driveFileIds: ['file-clean-arch'],
      },
    );
    // Only client-legacy (inside selected 'Client' tab) is marked Removing;
    // server-express and proglang-rust-intro MUST NOT be marked Removing!
    expect(dryResult.diff?.removed).toEqual([
      {
        entityType: 'TechStack',
        slug: 'client-legacy',
        name: 'Legacy Client',
        layer: 'client',
      },
    ]);

    await service.syncAll({
      dryRun: false,
      triggeredById: 'admin-1',
      sheetTabs: ['Client'],
      driveFolderKeys: [],
      driveFileIds: ['file-clean-arch'],
    });

    expect(techStackUpdateManyMock).toHaveBeenCalledWith({
      where: {
        layer: { in: ['client'] },
        slug: { notIn: ['client-react'] },
        sourceType: { not: 'MANUAL' },
        isActive: true,
      },
      data: { isActive: false },
    });
  });
});
