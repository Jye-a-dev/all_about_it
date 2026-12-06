import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role, type TechStack, TemplateStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { CreateTechStackDto, QueryTechStacksDto } from './dto/stacks.dto.js';
import { StacksController } from './stacks.controller.js';
import { StacksService } from './stacks.service.js';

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
    status: TemplateStatus.APPROVED,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('StacksController & StacksService', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('allows @Public() GET /api/v1/stacks and enforces RBAC on POST/PUT/DELETE (Guest -> 401, MEMBER -> 403, ADMIN -> allowed)', async () => {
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

    const findAllHandler = Object.getOwnPropertyDescriptor(
      StacksController.prototype,
      'findAll',
    )?.value as (...args: unknown[]) => unknown;
    const createHandler = Object.getOwnPropertyDescriptor(
      StacksController.prototype,
      'create',
    )?.value as (...args: unknown[]) => unknown;
    const updateHandler = Object.getOwnPropertyDescriptor(
      StacksController.prototype,
      'update',
    )?.value as (...args: unknown[]) => unknown;
    const removeHandler = Object.getOwnPropertyDescriptor(
      StacksController.prototype,
      'remove',
    )?.value as (...args: unknown[]) => unknown;

    // Public GET
    const publicCtx = createHttpContext({ headers: {} }, findAllHandler, StacksController);
    await expect(jwtGuard.canActivate(publicCtx)).resolves.toBe(true);
    expect(rolesGuard.canActivate(publicCtx)).toBe(true);

    // Guest POST/PUT/DELETE -> 401
    for (const handler of [createHandler, updateHandler, removeHandler]) {
      const guestCtx = createHttpContext({ headers: {} }, handler, StacksController);
      await expect(jwtGuard.canActivate(guestCtx)).rejects.toThrow(UnauthorizedException);
    }

    // MEMBER -> 403
    const memberToken = await jwtService.signAsync(
      {
        sub: 'u-member',
        githubId: 'gh-m',
        username: 'member',
        role: Role.MEMBER,
        jti: 'jti-m',
        type: 'access',
      },
      { secret: jwtSecret, expiresIn: '1h' },
    );
    for (const handler of [createHandler, updateHandler, removeHandler]) {
      const req: Record<string, unknown> = {
        headers: { authorization: `Bearer ${memberToken}` },
      };
      const ctx = createHttpContext(req, handler, StacksController);
      await expect(jwtGuard.canActivate(ctx)).resolves.toBe(true);
      expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
    }

    // ADMIN -> allowed
    const adminToken = await jwtService.signAsync(
      {
        sub: 'u-admin',
        githubId: 'gh-a',
        username: 'admin',
        role: Role.ADMIN,
        jti: 'jti-a',
        type: 'access',
      },
      { secret: jwtSecret, expiresIn: '1h' },
    );
    for (const handler of [createHandler, updateHandler, removeHandler]) {
      const req: Record<string, unknown> = {
        headers: { authorization: `Bearer ${adminToken}` },
      };
      const ctx = createHttpContext(req, handler, StacksController);
      await expect(jwtGuard.canActivate(ctx)).resolves.toBe(true);
      expect(rolesGuard.canActivate(ctx)).toBe(true);
    }
  });

  it('filters default active+APPROVED stacks and falls back to PostgreSQL when Redis is unavailable', async () => {
    const stack = makeStack();
    const findMany = vi.fn().mockResolvedValue([stack]);
    const count = vi.fn().mockResolvedValue(1);
    const prisma = { techStack: { findMany, count } } as unknown as PrismaService;
    const redis = {
      getJson: vi.fn().mockRejectedValue(new Error('Redis down')),
    } as unknown as RedisService;

    const service = new StacksService(prisma, redis);
    const res = await service.findAll(new QueryTechStacksDto());

    expect(res.items).toHaveLength(1);
    expect(res.meta).toEqual({ page: 1, limit: 50, total: 1, totalPages: 1 });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true, status: TemplateStatus.APPROVED },
        skip: 0,
        take: 50,
      }),
    );
  });

  it('serves default unfiltered page 1 from Redis cache when available', async () => {
    const cachedStack = makeStack();
    const findMany = vi.fn();
    const prisma = { techStack: { findMany, count: vi.fn() } } as unknown as PrismaService;
    const redis = {
      getJson: vi.fn().mockResolvedValue([cachedStack]),
    } as unknown as RedisService;

    const service = new StacksService(prisma, redis);
    const res = await service.findAll(new QueryTechStacksDto());

    expect(res.items).toEqual([cachedStack]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('validates repoUrl and ratingScore via DTO ValidationPipe', async () => {
    await expect(
      pipe.transform(
        {
          layer: 'server',
          name: 'Bad URL Stack',
          repoUrl: 'http://gitlab.com/org/repo',
        },
        { type: 'body', metatype: CreateTechStackDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        {
          layer: 'server',
          name: 'Bad Score Stack',
          ratingScore: 11,
        },
        { type: 'body', metatype: CreateTechStackDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('auto-generates kebab-case slug, rejects duplicate slug (409), rejects invalid ports, and invalidates Redis on create/softDelete', async () => {
    const createMock = vi.fn().mockResolvedValue(makeStack({ slug: 'server-tieng-viet' }));
    const findUniqueMock = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeStack({ slug: 'server-tieng-viet' }));
    const updateMock = vi
      .fn()
      .mockResolvedValue(makeStack({ isActive: false, status: TemplateStatus.ARCHIVED }));

    const prisma = {
      techStack: {
        findUnique: findUniqueMock,
        create: createMock,
        update: updateMock,
      },
    } as unknown as PrismaService;
    const delMock = vi.fn().mockResolvedValue(2);
    const redis = { del: delMock } as unknown as RedisService;

    const service = new StacksService(prisma, redis);

    // 1. Create with Vietnamese name -> kebab-case slug
    const created = await service.create({
      layer: 'server',
      name: 'Tiếng Việt',
      defaultPort: 3000,
    });
    expect(created.slug).toBe('server-tieng-viet');
    expect(delMock).toHaveBeenCalledWith(
      REDIS_CACHE_KEYS.TEMPLATES_APPROVED,
      REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
    );

    // 2. Duplicate slug -> 409 Conflict
    await expect(
      service.create({
        layer: 'server',
        name: 'Tiếng Việt',
      }),
    ).rejects.toThrow(ConflictException);

    // 3. Forbidden port 5432 / mismatched layer port -> 400
    await expect(
      service.create({
        layer: 'cli',
        name: 'My CLI',
        defaultPort: 5432,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create({
        layer: 'client',
        name: 'NextJS',
        defaultPort: 3000,
      }),
    ).rejects.toThrow(BadRequestException);

    // 4. Soft-delete sets isActive=false & status=ARCHIVED
    findUniqueMock.mockResolvedValueOnce(makeStack());
    const archived = await service.softDelete('11111111-1111-4111-8111-111111111111');
    expect(archived.isActive).toBe(false);
    expect(archived.status).toBe(TemplateStatus.ARCHIVED);

    // 5. Missing ID on findOne -> 404
    findUniqueMock.mockResolvedValueOnce(null);
    await expect(service.findOne('missing-slug')).rejects.toThrow(NotFoundException);
  });
});
