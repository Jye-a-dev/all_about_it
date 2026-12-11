import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  type ExecutionContext,
  ValidationPipe,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type TechStack, TemplateStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { CalculatorController } from './calculator.controller.js';
import { CalculatorService } from './calculator.service.js';
import { EstimateArchitectureDto } from './dto/calculator.dto.js';

function createHttpContext(
  request: Record<string, unknown>,
  handler: (...args: unknown[]) => unknown,
  cls: new (...args: never[]) => unknown,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function makeStack(overrides: Partial<TechStack> = {}): TechStack {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'server-nestjs',
    layer: 'server',
    name: 'NestJS',
    language: 'TypeScript',
    repoUrl: 'https://github.com/nestjs/nest',
    defaultPort: 3000,
    byColor: 'red',
    archType: 'Modular Monolith',
    scaleTags: ['ĐAMH', 'ĐATN'],
    ratingScore: 9.5,
    stars: 0,
    lastCommitAt: null,
    isStale: false,
    architectureOverview: null,
    whenToUse: null,
    whenToAvoid: null,
    detailNotes: null,
    sourceType: 'SHEETS_SYNC',
    isAdminEdited: false,
    status: TemplateStatus.APPROVED,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeSampleRegistryPayload() {
  return {
    version: '0.0.1',
    generatedAt: '2026-12-08T00:00:00.000Z',
    techStacks: [],
    combinations: [
      {
        slug: 'web-saas-nextjs-nestjs',
        field: 'SaaS',
        name: 'NextJS + NestJS SaaS',
        explain: 'Full-stack TypeScript monorepo with Caddy',
        formula: 'Client(NextJS) + Server(NestJS) + PostgreSQL',
        scale: 'ĐATN, Start Up',
        startUp: 'Yes',
        damh: 'Yes',
        datn: 'Yes',
      },
      {
        slug: 'ai-rag-fastapi',
        field: 'AI',
        name: 'NextJS + NestJS + FastAPI RAG',
        explain: 'Lean RAG copilot with pgvector',
        formula: 'Client(NextJS) + Server(NestJS) + AI(FastAPI)',
        scale: 'ĐATN, Start Up',
        startUp: 'Yes',
        damh: '',
        datn: 'Yes',
      },
    ],
    note: {
      colors: [{ code: 'blue', group: 'Frontend' }],
      terms: [{ term: 'RAG', explanation: 'Retrieval-Augmented Generation' }],
    },
    tutorial: [{ section: 'Ports', key: 'Server', value: '3000', note: null }],
    calculator: [{ category: 'Scale', key: 'solo', label: 'Solo', value: 'monolith', description: null }],
    skillsTree: [],
  };
}

describe('CalculatorController & CalculatorService', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('exposes registry, combinations, and estimate as @Public() for Guest', async () => {
    const configService = { get: () => jwtSecret } as unknown as ConfigService<EnvConfig, true>;
    const redisService = {
      getClient: () => ({ get: vi.fn().mockResolvedValue(null) }),
    } as unknown as RedisService;
    const prismaService = { user: { upsert: vi.fn() } } as unknown as PrismaService;

    const jwtGuard = new JwtAuthGuard(
      reflector,
      jwtService,
      configService,
      redisService,
      prismaService,
    );
    const rolesGuard = new RolesGuard(reflector);

    for (const methodName of ['getRegistry', 'getCombinations', 'estimate'] as const) {
      const handler = Object.getOwnPropertyDescriptor(
        CalculatorController.prototype,
        methodName,
      )?.value as (...args: unknown[]) => unknown;
      const ctx = createHttpContext({ headers: {} }, handler, CalculatorController);
      await expect(jwtGuard.canActivate(ctx)).resolves.toBe(true);
      expect(rolesGuard.canActivate(ctx)).toBe(true);
    }
  });

  it('reads registry from Redis cache, falls back to DB on miss, and returns empty defaults if DB is empty', async () => {
    const memoryStore = new Map<string, unknown>();
    const snapshotFindFirst = vi.fn().mockResolvedValue({
      id: 'snap-1',
      versionHash: 'hash-abc',
      rawPayloadJson: makeSampleRegistryPayload(),
      isActive: true,
      syncedById: null,
      createdAt: new Date('2026-12-08T00:00:00.000Z'),
    });

    const prisma = {
      registrySnapshot: { findFirst: snapshotFindFirst },
      techStack: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const getJsonMock = vi.fn((key: string) => Promise.resolve(memoryStore.get(key) ?? null));
    const setJsonMock = vi.fn((key: string, val: unknown) => {
      memoryStore.set(key, val);
      return Promise.resolve();
    });
    const redis = { getJson: getJsonMock, setJson: setJsonMock } as unknown as RedisService;

    const service = new CalculatorService(prisma, redis);

    // 1. Cache miss -> DB query + Redis warm-up
    const first = await service.getActiveRegistry();
    expect(first.versionHash).toBe('hash-abc');
    expect(first.combinations).toHaveLength(2);
    expect(first.notes.colors).toHaveLength(1);
    expect(snapshotFindFirst).toHaveBeenCalledTimes(1);
    expect(setJsonMock).toHaveBeenCalledWith(
      REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
      expect.objectContaining({ versionHash: 'hash-abc' }),
    );

    // 2. Cache hit -> no extra DB query
    const second = await service.getActiveRegistry();
    expect(second.versionHash).toBe('hash-abc');
    expect(snapshotFindFirst).toHaveBeenCalledTimes(1);

    // 3. Empty DB -> valid empty object (no 500)
    memoryStore.clear();
    snapshotFindFirst.mockResolvedValueOnce(null);
    const empty = await service.getActiveRegistry();
    expect(empty).toEqual({
      versionHash: null,
      syncedAt: null,
      combinations: [],
      notes: { colors: [], terms: [] },
      tutorial: [],
      calculator: [],
    });
  });

  it('filters combinations by field, scale, and search', async () => {
    const prisma = {
      registrySnapshot: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const redis = {
      getJson: vi.fn().mockResolvedValue({
        versionHash: 'hash-1',
        ...makeSampleRegistryPayload(),
      }),
      setJson: vi.fn(),
    } as unknown as RedisService;

    const service = new CalculatorService(prisma, redis);

    const byField = await service.getCombinations({ field: 'saas' });
    expect(byField).toHaveLength(1);
    expect(byField[0]?.slug).toBe('web-saas-nextjs-nestjs');

    const byScale = await service.getCombinations({ scale: 'ĐAMH' });
    expect(byScale).toHaveLength(1);
    expect(byScale[0]?.slug).toBe('web-saas-nextjs-nestjs');

    const bySearch = await service.getCombinations({ search: 'pgvector' });
    expect(bySearch).toHaveLength(1);
    expect(bySearch[0]?.slug).toBe('ai-rag-fastapi');
  });

  it('validates DTO, rejects unknown stackSlugs with 400, detects duplicate layer conflicts, emits over-engineering warnings, and caches estimates in Redis', async () => {
    await expect(
      pipe.transform(
        { scale: 'Solo', extraField: 'blocked' },
        { type: 'body', metatype: EstimateArchitectureDto },
      ),
    ).rejects.toThrow(BadRequestException);

    const memoryStore = new Map<string, unknown>();
    const clientStack = makeStack({
      id: 'c1',
      slug: 'client-nextjs',
      layer: 'client',
      name: 'NextJS',
      defaultPort: 5000,
    });
    const nestStack = makeStack({
      id: 's1',
      slug: 'server-nestjs',
      layer: 'server',
      name: 'NestJS',
      defaultPort: 3000,
    });
    const expressStack = makeStack({
      id: 's2',
      slug: 'server-express',
      layer: 'server',
      name: 'Express',
      defaultPort: 3000,
    });
    const blockchainStack = makeStack({
      id: 'b1',
      slug: 'blockchain-hardhat',
      layer: 'blockchain',
      name: 'Hardhat',
      defaultPort: 9000,
    });

    const techStackFindMany = vi.fn(
      (args?: { where?: { slug?: { in?: string[] } } }) => {
        const requested = args?.where?.slug?.in;
        const all = [clientStack, nestStack, expressStack, blockchainStack];
        if (!requested) {
          return Promise.resolve(all);
        }
        return Promise.resolve(all.filter((s) => requested.includes(s.slug)));
      },
    );

    const prisma = {
      registrySnapshot: { findFirst: vi.fn().mockResolvedValue(null) },
      techStack: { findMany: techStackFindMany },
    } as unknown as PrismaService;

    const redis = {
      getJson: vi.fn((key: string) => {
        if (key === REDIS_CACHE_KEYS.REGISTRY_ACTIVE) {
          return Promise.resolve({ versionHash: 'hash-1', ...makeSampleRegistryPayload() });
        }
        return Promise.resolve(memoryStore.get(key) ?? null);
      }),
      setJson: vi.fn((key: string, val: unknown) => {
        memoryStore.set(key, val);
        return Promise.resolve();
      }),
    } as unknown as RedisService;

    const service = new CalculatorService(prisma, redis);

    // 1. Unknown slug -> 400
    await expect(
      service.estimate({
        scale: 'Solo',
        stackSlugs: ['client-nextjs', 'non-existent-stack'],
      }),
    ).rejects.toThrow(BadRequestException);

    // 2. Duplicate server layer + heavy reserved blockchain layer for Solo -> conflicts + overEngineeringWarnings
    const conflictResult = await service.estimate({
      scale: 'Solo',
      field: 'SaaS',
      stackSlugs: ['client-nextjs', 'server-nestjs', 'server-express', 'blockchain-hardhat'],
      trafficTier: 'low',
    });

    expect(conflictResult.cached).toBe(false);
    expect(conflictResult.compatibility.conflicts.some((c) => c.code === 'DUPLICATE_LAYER')).toBe(true);
    expect(conflictResult.compatibility.score).toBeLessThan(100);
    expect(
      conflictResult.overEngineeringWarnings.some(
        (w) => w.code === 'OVER_ENGINEERING_MULTIPLE_BACKENDS',
      ),
    ).toBe(true);
    expect(
      conflictResult.overEngineeringWarnings.some(
        (w) => w.code === 'OVER_ENGINEERING_HEAVY_RESERVED_LAYERS',
      ),
    ).toBe(true);

    // 3. Clean Solo estimate -> cached: false on 1st call, cached: true on 2nd call
    const dbCallsBefore = techStackFindMany.mock.calls.length;
    const firstClean = await service.estimate({
      scale: 'Solo',
      field: 'SaaS',
      stackSlugs: ['server-nestjs', 'client-nextjs'],
      trafficTier: 'low',
    });
    expect(firstClean.cached).toBe(false);
    expect(firstClean.compatibility.score).toBe(100);
    expect(firstClean.overEngineeringWarnings).toHaveLength(0);
    expect(firstClean.infrastructureEstimate.envPreview).toMatchObject({
      CL_USER_PORT: '5000',
      SERVER_PORT: '3000',
      POSTGRES_PORT: '5432',
      REDIS_PORT: '6379',
    });
    expect(firstClean.cliCommand).toBe(
      'npx allaboutit init --name my-allaboutit-app --scale "Solo" --stack client-nextjs,server-nestjs',
    );
    const dbCallsAfterFirst = techStackFindMany.mock.calls.length;
    expect(dbCallsAfterFirst).toBeGreaterThan(dbCallsBefore);

    // 2nd call with reordered/duplicated slugs -> hits deterministic cache
    const secondClean = await service.estimate({
      scale: 'Solo',
      field: 'SaaS',
      stackSlugs: ['client-nextjs', 'server-nestjs', 'client-nextjs'],
      trafficTier: 'low',
    });
    expect(secondClean.cached).toBe(true);
    expect(techStackFindMany.mock.calls.length).toBe(dbCallsAfterFirst);
  });
});
