import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role, SyncSource, SyncStatus } from '@prisma/client';
import type { Queue } from 'bullmq';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CmsSyncService } from '../cms/cms-sync.service.js';
import { CmsValidatorService } from '../cms/cms-validator.service.js';
import { SyncTriggerController } from '../cms/cms.controller.js';
import type { GoogleWorkspaceConnector } from '../cms/google-workspace.connector.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CmsSyncJobData } from '../queue/queue.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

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

describe('AdminModule & Sync Management (T-011)', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();

  it('blocks Guest (401) and MEMBER/CONTRIBUTOR (403) on AdminController and SyncTriggerController', async () => {
    const configService = { get: () => jwtSecret } as unknown as ConfigService<EnvConfig, true>;
    const redisService = {
      getClient: () => ({ get: vi.fn().mockResolvedValue(null) }),
    } as unknown as RedisService;
    const prismaService = {} as unknown as PrismaService;

    const jwtGuard = new JwtAuthGuard(
      reflector,
      jwtService,
      configService,
      redisService,
      prismaService,
    );
    const rolesGuard = new RolesGuard(reflector);

    const adminHandler = Object.getOwnPropertyDescriptor(AdminController.prototype, 'listUsers')
      ?.value as (...args: unknown[]) => unknown;
    const syncAliasHandler = Object.getOwnPropertyDescriptor(
      SyncTriggerController.prototype,
      'triggerSync',
    )?.value as (...args: unknown[]) => unknown;

    // Guest -> 401
    await expect(
      jwtGuard.canActivate(createHttpContext({ headers: {} }, adminHandler, AdminController)),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      jwtGuard.canActivate(
        createHttpContext({ headers: {} }, syncAliasHandler, SyncTriggerController),
      ),
    ).rejects.toThrow(UnauthorizedException);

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
    const memberReq: Record<string, unknown> = {
      headers: { authorization: `Bearer ${memberToken}` },
    };
    const memberAdminCtx = createHttpContext(memberReq, adminHandler, AdminController);
    expect(await jwtGuard.canActivate(memberAdminCtx)).toBe(true);
    expect(() => rolesGuard.canActivate(memberAdminCtx)).toThrow(ForbiddenException);

    const memberSyncCtx = createHttpContext(memberReq, syncAliasHandler, SyncTriggerController);
    expect(await jwtGuard.canActivate(memberSyncCtx)).toBe(true);
    expect(() => rolesGuard.canActivate(memberSyncCtx)).toThrow(ForbiddenException);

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
    const adminReq: Record<string, unknown> = {
      headers: { authorization: `Bearer ${adminToken}` },
    };
    const adminCtx = createHttpContext(adminReq, adminHandler, AdminController);
    expect(await jwtGuard.canActivate(adminCtx)).toBe(true);
    expect(rolesGuard.canActivate(adminCtx)).toBe(true);
  });

  it('triggers sync via /v1/sync/trigger alias and forwards triggeredById', async () => {
    const startBackgroundLiveSyncSpy = vi.fn().mockResolvedValue({
      syncLogId: 'log-alias-1',
      status: SyncStatus.RUNNING,
      dryRun: false,
    });
    const mockSyncService = {
      syncAll: vi.fn(),
      startBackgroundLiveSync: startBackgroundLiveSyncSpy,
      enqueueAsyncSync: vi.fn(),
    } as unknown as CmsSyncService;

    const controller = new SyncTriggerController(mockSyncService);
    const statusSpy = vi.fn();
    const res = { status: statusSpy } as unknown as Response;
    const adminUser: AuthenticatedUser = {
      id: 'admin-uuid-1',
      githubId: 'gh-admin',
      username: 'admin',
      role: Role.ADMIN,
      jti: 'jti-1',
      exp: 9999999999,
    };

    const result = await controller.triggerSync(adminUser, { source: 'sheets', dryRun: false }, res);
    expect(statusSpy).toHaveBeenCalledWith(202);
    expect(result).toMatchObject({
      syncLogId: 'log-alias-1',
      status: SyncStatus.RUNNING,
      dryRun: false,
    });
    expect(startBackgroundLiveSyncSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        triggeredById: 'admin-uuid-1',
        source: 'sheets',
      }),
    );
  });

  it('lists SyncLogs with pagination, filters, triggeredBy and snapshot summaries', async () => {
    const findManySpy = vi.fn().mockResolvedValue([
      {
        id: 'log-1',
        source: SyncSource.GOOGLE_SHEETS,
        status: SyncStatus.SUCCESS,
        recordsProcessed: 12,
        durationMs: 42,
        triggeredBy: { id: 'admin-1', username: 'admin', avatarUrl: null },
        snapshot: { id: 'snap-1', versionHash: 'abc', isActive: true },
        createdAt: new Date(),
      },
    ]);
    const countSpy = vi.fn().mockResolvedValue(1);

    const prisma = {
      syncLog: {
        findMany: findManySpy,
        count: countSpy,
        findUnique: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new CmsSyncService(
      {} as GoogleWorkspaceConnector,
      new CmsValidatorService(),
      prisma,
      {} as RedisService,
      { get: vi.fn() } as unknown as ConfigService<EnvConfig, true>,
      { add: vi.fn() } as unknown as Queue<CmsSyncJobData>,
    );

    const logsResult = await service.getSyncLogs({
      page: 2,
      limit: 10,
      source: SyncSource.GOOGLE_SHEETS,
      status: SyncStatus.SUCCESS,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { source: SyncSource.GOOGLE_SHEETS, status: SyncStatus.SUCCESS },
        skip: 10,
        take: 10,
        include: {
          triggeredBy: { select: { id: true, username: true, avatarUrl: true } },
          snapshot: { select: { id: true, versionHash: true, isActive: true } },
        },
      }),
    );
    expect(logsResult.meta).toEqual({ page: 2, limit: 10, total: 1, totalPages: 1 });
    expect(logsResult.items).toHaveLength(1);

    await expect(service.getSyncLogById('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('lists users without githubAccessTokenEncrypted and returns _count', async () => {
    const safeUser = {
      id: 'user-1',
      githubId: '12345',
      username: 'octocat',
      email: 'octo@example.com',
      avatarUrl: null,
      role: Role.MEMBER,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { presets: 2, skillProgress: 3, aiLogs: 1 },
    };

    const findManySpy = vi.fn().mockResolvedValue([safeUser]);
    const countSpy = vi.fn().mockResolvedValue(1);
    const prisma = {
      user: {
        findMany: findManySpy,
        count: countSpy,
      },
    } as unknown as PrismaService;

    const service = new AdminService(prisma);
    const result = await service.listUsers({ page: 1, limit: 20, role: Role.MEMBER, search: 'octo' });

    const callArg = findManySpy.mock.calls[0]?.[0] as {
      select: Record<string, unknown>;
      where: Record<string, unknown>;
    };
    expect(callArg.select).not.toHaveProperty('githubAccessTokenEncrypted');
    expect(callArg.select._count).toEqual({
      select: { presets: true, skillProgress: true, aiLogs: true },
    });
    expect(result.items[0]).not.toHaveProperty('githubAccessTokenEncrypted');
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('updates user role validly and blocks self-demotion & last-admin demotion (400)', async () => {
    const findUniqueSpy = vi.fn();
    const countSpy = vi.fn();
    const updateSpy = vi.fn();

    const prisma = {
      user: {
        findUnique: findUniqueSpy,
        count: countSpy,
        update: updateSpy,
      },
    } as unknown as PrismaService;

    const service = new AdminService(prisma);

    // 1. Self-demotion blocked
    findUniqueSpy.mockResolvedValueOnce({ id: 'admin-1', role: Role.ADMIN });
    await expect(
      service.updateUserRole('admin-1', { role: Role.MEMBER }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);

    // 2. Last remaining ADMIN demotion blocked
    findUniqueSpy.mockResolvedValueOnce({ id: 'admin-2', role: Role.ADMIN });
    countSpy.mockResolvedValueOnce(1);
    await expect(
      service.updateUserRole('admin-2', { role: Role.CONTRIBUTOR }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);

    // 3. Valid role update succeeds
    findUniqueSpy.mockResolvedValueOnce({ id: 'member-1', role: Role.MEMBER });
    updateSpy.mockResolvedValueOnce({
      id: 'member-1',
      githubId: 'gh-1',
      username: 'dev1',
      email: null,
      avatarUrl: null,
      role: Role.CONTRIBUTOR,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { presets: 0, skillProgress: 0, aiLogs: 0 },
    });

    const updated = await service.updateUserRole(
      'member-1',
      { role: Role.CONTRIBUTOR },
      'admin-1',
    );
    expect(updated.role).toBe(Role.CONTRIBUTOR);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('returns dashboard stats with user counts by role, entity counts, active snapshot, and last sync', async () => {
    const prisma = {
      user: {
        groupBy: vi.fn().mockResolvedValue([
          { role: Role.ADMIN, _count: { _all: 1 } },
          { role: Role.MEMBER, _count: { _all: 4 } },
        ]),
      },
      techStack: { count: vi.fn().mockResolvedValue(15) },
      skillNode: { count: vi.fn().mockResolvedValue(42) },
      preset: { count: vi.fn().mockResolvedValue(7) },
      knowledgeChunk: { count: vi.fn().mockResolvedValue(120) },
      registrySnapshot: {
        findFirst: vi.fn().mockResolvedValue({ versionHash: 'snap-hash-xyz' }),
      },
      syncLog: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'log-99',
          source: SyncSource.GOOGLE_SHEETS,
          status: SyncStatus.SUCCESS,
          recordsProcessed: 15,
          durationMs: 250,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        }),
      },
    } as unknown as PrismaService;

    const service = new AdminService(prisma);
    const stats = await service.getDashboardStats();

    expect(stats).toMatchObject({
      totalUsers: 5,
      usersByRole: {
        GUEST: 0,
        MEMBER: 4,
        CONTRIBUTOR: 0,
        ADMIN: 1,
      },
      activeTechStacks: 15,
      totalSkillNodes: 42,
      totalPresets: 7,
      totalKnowledgeChunks: 120,
      activeRegistryVersionHash: 'snap-hash-xyz',
    });
    expect(stats.lastSync?.id).toBe('log-99');
  });
});
