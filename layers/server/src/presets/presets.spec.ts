import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type Preset, Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import { CreatePresetDto } from './dto/presets.dto.js';
import { PresetsController } from './presets.controller.js';
import { PresetsService } from './presets.service.js';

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

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'owner-user-1',
    githubId: 'gh-owner-1',
    username: 'owner1',
    role: Role.MEMBER,
    jti: 'jti-1',
    exp: 9999999999,
    ...overrides,
  };
}

function makePreset(overrides: Partial<Preset> = {}): Preset {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    ownerId: 'owner-user-1',
    title: 'My Modular Stack',
    field: 'Web',
    domain: 'SaaS',
    scale: 'ĐATN',
    selectedLayersJson: { client: 'client-nextjs', server: 'server-nestjs' },
    generatedEnv: 'CL_USER_PORT=5000\nSERVER_PORT=3000\n',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('PresetsController & PresetsService', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('blocks Guest (401) and allows authenticated MEMBER/ADMIN on Presets endpoints', async () => {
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

    const handlers = ['findAll', 'findOne', 'create', 'update', 'remove'].map(
      (name) =>
        Object.getOwnPropertyDescriptor(PresetsController.prototype, name)?.value as (
          ...args: unknown[]
        ) => unknown,
    );

    // Guest -> 401
    for (const handler of handlers) {
      const ctx = createHttpContext({ headers: {} }, handler, PresetsController);
      await expect(jwtGuard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    }

    // MEMBER -> allowed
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

    for (const handler of handlers) {
      const req: Record<string, unknown> = {
        headers: { authorization: `Bearer ${memberToken}` },
      };
      const ctx = createHttpContext(req, handler, PresetsController);
      await expect(jwtGuard.canActivate(ctx)).resolves.toBe(true);
      expect(rolesGuard.canActivate(ctx)).toBe(true);
    }
  });

  it('rejects whitelisted-forbidden ownerId in CreatePresetDto payload', async () => {
    await expect(
      pipe.transform(
        {
          ownerId: 'spoofed-owner',
          title: 'Valid Title',
          scale: 'Solo',
          selectedLayersJson: { server: 'server-nestjs' },
        },
        { type: 'body', metatype: CreatePresetDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces ownerId == user.id on findAll, findOne, update, and remove (403 on mismatch)', async () => {
    const owner = makeUser({ id: 'owner-user-1', role: Role.MEMBER });
    const otherUser = makeUser({ id: 'other-user-2', role: Role.ADMIN });
    const preset = makePreset({ ownerId: owner.id });

    const findManyMock = vi.fn().mockResolvedValue([preset]);
    const findUniqueMock = vi.fn().mockResolvedValue(preset);
    const deleteMock = vi.fn().mockResolvedValue(preset);

    const prisma = {
      preset: {
        findMany: findManyMock,
        findUnique: findUniqueMock,
        delete: deleteMock,
      },
    } as unknown as PrismaService;

    const service = new PresetsService(prisma);

    // findAll scopes strictly to user.id
    await service.findAllForUser(owner, {});
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: owner.id },
        orderBy: { updatedAt: 'desc' },
      }),
    );

    // Owner succeeds
    await expect(service.findOneForUser(preset.id, owner)).resolves.toEqual(preset);

    // Other user (even ADMIN) gets 403 Forbidden
    await expect(service.findOneForUser(preset.id, otherUser)).rejects.toThrow(ForbiddenException);
    await expect(
      service.update(preset.id, otherUser, { title: 'Hacked' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.remove(preset.id, otherUser)).rejects.toThrow(ForbiddenException);

    // Missing preset -> 404
    findUniqueMock.mockResolvedValueOnce(null);
    await expect(service.findOneForUser(preset.id, owner)).rejects.toThrow(NotFoundException);
  });

  it('rejects non-existent or inactive stackSlug in selectedLayersJson', async () => {
    const owner = makeUser();
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([
          { slug: 'client-nextjs', isActive: true },
          { slug: 'server-archived', isActive: false },
        ]),
      },
      preset: { create: vi.fn() },
    } as unknown as PrismaService;

    const service = new PresetsService(prisma);

    await expect(
      service.create(owner, {
        title: 'Bad Stack Preset',
        scale: 'ĐATN',
        selectedLayersJson: {
          client: 'client-nextjs',
          server: 'server-archived',
          ai: 'ai-missing',
        },
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('auto-generates locked generatedEnv when omitted and validates locked ports when provided', async () => {
    const owner = makeUser();
    const createMock = vi.fn().mockImplementation((args: { data: { generatedEnv: string } }) =>
      Promise.resolve(makePreset({ generatedEnv: args.data.generatedEnv })),
    );
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([
          { slug: 'client-nextjs', isActive: true },
          { slug: 'server-nestjs', isActive: true },
          { slug: 'mobile-expo', isActive: true },
        ]),
      },
      preset: { create: createMock },
    } as unknown as PrismaService;

    const service = new PresetsService(prisma);

    const created = await service.create(owner, {
      title: 'Full Preset',
      scale: 'Start Up',
      selectedLayersJson: {
        client: 'client-nextjs',
        server: 'server-nestjs',
        mobile: 'mobile-expo',
      },
    });

    expect(created.generatedEnv).toContain('CL_USER_PORT=5000');
    expect(created.generatedEnv).toContain('SERVER_PORT=3000');
    expect(created.generatedEnv).toContain('AI_PORT=3100');
    expect(created.generatedEnv).toContain('POSTGRES_PORT=5432');
    expect(created.generatedEnv).toContain('REDIS_PORT=6379');
    expect(created.generatedEnv).toContain('MOBILE_PORT=8000');

    // Rejects wrong locked port in generatedEnv
    await expect(
      service.create(owner, {
        title: 'Bad Env Preset',
        scale: 'Solo',
        selectedLayersJson: { server: 'server-nestjs' },
        generatedEnv: 'SERVER_PORT=4000\n',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects dangerous execution env keys and command injection in generatedEnv with 400 BadRequestException', async () => {
    const owner = makeUser();
    const existingPreset = makePreset({ ownerId: owner.id });
    const prisma = {
      techStack: {
        findMany: vi.fn().mockResolvedValue([{ slug: 'server-nestjs', isActive: true }]),
      },
      preset: {
        create: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(existingPreset),
        update: vi.fn(),
      },
    } as unknown as PrismaService;

    const service = new PresetsService(prisma);

    const maliciousEnvs = [
      'NODE_OPTIONS=--require /tmp/pwn.js\n',
      'export LD_PRELOAD=/tmp/pwn.so\n',
      'LD_LIBRARY_PATH=/tmp/evil\n',
      'PATH=/tmp/evil:$PATH\n',
      'BASH_ENV=/tmp/pwn.sh\n',
      'ENV=/tmp/pwn.sh\n',
      'APP_NAME=$(whoami)\n',
      'APP_NAME=`id`\n',
      'APP_NAME=safe\0evil\n',
    ];

    for (const generatedEnv of maliciousEnvs) {
      await expect(
        service.create(owner, {
          title: 'Malicious Env Preset',
          scale: 'Solo',
          selectedLayersJson: { server: 'server-nestjs' },
          generatedEnv,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.update(existingPreset.id, owner, {
          generatedEnv,
        }),
      ).rejects.toThrow(BadRequestException);
    }
  });
});
