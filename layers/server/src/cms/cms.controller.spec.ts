import { randomBytes } from 'node:crypto';
import {
  type ExecutionContext,
  ForbiddenException,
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
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CmsSyncJobData } from '../queue/queue.constants.js';
import type { RedisService } from '../redis/redis.service.js';
import { CmsSyncService } from './cms-sync.service.js';
import { CmsValidationException, CmsValidatorService } from './cms-validator.service.js';
import { CmsController } from './cms.controller.js';
import type { GoogleWorkspaceConnector } from './google-workspace.connector.js';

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

describe('CmsController RBAC & CmsSyncService Rollback', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();

  it('enforces RBAC on POST /api/v1/admin/sync (Guest -> 401, MEMBER -> 403, ADMIN -> 200/202)', async () => {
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

    const syncAllSpy = vi.fn().mockResolvedValue({
      versionHash: 'abc123',
      snapshotId: null,
      recordsProcessed: 5,
      durationMs: 12,
      dryRun: true,
    });
    const startBackgroundLiveSyncSpy = vi.fn().mockResolvedValue({
      syncLogId: 'log-123',
      status: SyncStatus.RUNNING,
      dryRun: false,
    });
    const mockSyncService = {
      syncAll: syncAllSpy,
      startBackgroundLiveSync: startBackgroundLiveSyncSpy,
      enqueueAsyncSync: vi.fn().mockResolvedValue({
        queued: true,
        jobId: 'job-99',
        queue: 'cms-sync-queue',
      }),
    } as unknown as CmsSyncService;

    const controller = new CmsController(mockSyncService);
    const handler = Object.getOwnPropertyDescriptor(CmsController.prototype, 'triggerSync')?.value as (
      ...args: unknown[]
    ) => unknown;

    // 1. Guest (no token) -> 401
    const guestCtx = createHttpContext({ headers: {} }, handler, CmsController);
    await expect(jwtGuard.canActivate(guestCtx)).rejects.toThrow(UnauthorizedException);

    // 2. MEMBER token -> passes JwtAuthGuard, blocked by RolesGuard with 403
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
    const memberCtx = createHttpContext(memberReq, handler, CmsController);
    expect(await jwtGuard.canActivate(memberCtx)).toBe(true);
    expect(() => rolesGuard.canActivate(memberCtx)).toThrow(ForbiddenException);

    // 3. ADMIN token -> passes both guards and executes controller (200 sync / 202 async)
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
    const adminCtx = createHttpContext(adminReq, handler, CmsController);
    expect(await jwtGuard.canActivate(adminCtx)).toBe(true);
    expect(rolesGuard.canActivate(adminCtx)).toBe(true);

    const statusSpy = vi.fn();
    const res = { status: statusSpy } as unknown as Response;
    const adminUser = adminReq.user as AuthenticatedUser;

    const dryRunRes = await controller.triggerSync(
      adminUser,
      { dryRun: true, frameworkSheetId: 'override-sheet-1' },
      res,
    );
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(dryRunRes).toMatchObject({ snapshotId: null, dryRun: true });
    expect(syncAllSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        triggeredById: 'u-admin',
        dryRun: true,
        frameworkSheetId: 'override-sheet-1',
      }),
    );

    const liveRes = await controller.triggerSync(
      adminUser,
      { dryRun: false, frameworkSheetId: 'override-sheet-1' },
      res,
    );
    expect(statusSpy).toHaveBeenCalledWith(202);
    expect(liveRes).toMatchObject({
      syncLogId: 'log-123',
      status: SyncStatus.RUNNING,
      dryRun: false,
    });
    expect(startBackgroundLiveSyncSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        triggeredById: 'u-admin',
        frameworkSheetId: 'override-sheet-1',
      }),
    );

    const asyncRes = await controller.triggerSync(adminUser, { async: true }, res);
    expect(statusSpy).toHaveBeenCalledWith(202);
    expect(asyncRes).toMatchObject({ queued: true, jobId: 'job-99' });
  });

  it('exposes GET /api/v1/admin/sync/sources for ADMIN only', async () => {
    const sampleSources = {
      spreadsheet: {
        id: 'sheet-1',
        title: 'Framework',
        tabs: [
          { name: 'Client', index: 0 },
          { name: 'Server', index: 1 },
        ],
      },
      drive: {
        folders: [
          {
            key: 'knowledge' as const,
            id: 'folder-k',
            name: 'Knowledge',
            files: [{ id: 'file-1', name: 'Clean.md', mimeType: 'text/markdown' }],
          },
          {
            key: 'programming_language' as const,
            id: 'folder-pl',
            name: 'Programming_Language',
            files: [],
          },
        ],
      },
    };
    const getSourcesSpy = vi.fn().mockResolvedValue(sampleSources);
    const controller = new CmsController({
      getAvailableSyncSources: getSourcesSpy,
    } as unknown as CmsSyncService);

    const res = await controller.getSyncSources();
    expect(getSourcesSpy).toHaveBeenCalledTimes(1);
    expect(res).toEqual(sampleSources);
  });

  it('aborts transaction and logs SyncStatus.FAILED on 422 validation error without touching active snapshot', async () => {
    const connector = {
      fetchAll: vi.fn().mockResolvedValue({
        techStacks: [
          {
            sheetTab: 'Server',
            rowNumber: 2,
            layer: 'server',
            name: 'Invalid URL',
            language: 'TS',
            repoUrl: 'http://not-github.local/bad',
            ratingRaw: '9',
            scaleTags: [],
            byColor: null,
            archType: null,
            comment: null,
            defaultPort: 3000,
            explicitId: null,
          },
        ],
        combinations: [],
        note: { colors: [], terms: [] },
        tutorial: [],
        calculator: [],
        skillNodes: [],
        metadata: {
          spreadsheetId: 'sheet-1',
          tabsRead: ['Server'],
          fetchedAt: new Date().toISOString(),
        },
      }),
    } as unknown as GoogleWorkspaceConnector;

    const transactionSpy = vi.fn();
    const createLogSpy = vi.fn().mockResolvedValue({ id: 'log-1' });
    const prisma = {
      $transaction: transactionSpy,
      syncLog: { create: createLogSpy },
    } as unknown as PrismaService;

    const redisService = { setJson: vi.fn() } as unknown as RedisService;
    const configService = { get: vi.fn() } as unknown as ConfigService<EnvConfig, true>;
    const queue = { add: vi.fn() } as unknown as Queue<CmsSyncJobData>;

    const service = new CmsSyncService(
      connector,
      new CmsValidatorService(),
      prisma,
      redisService,
      configService,
      queue,
    );

    await expect(service.syncAll({ triggeredById: 'admin-1' })).rejects.toThrow(
      CmsValidationException,
    );

    expect(transactionSpy).not.toHaveBeenCalled();
    expect(createLogSpy).toHaveBeenCalledTimes(1);
    const loggedCall = createLogSpy.mock.calls[0]?.[0] as {
      data: {
        source: SyncSource;
        status: SyncStatus;
        triggeredById: string | null;
        recordsProcessed: number;
      };
    };
    expect(loggedCall.data).toMatchObject({
      source: SyncSource.GOOGLE_SHEETS,
      status: SyncStatus.FAILED,
      triggeredById: 'admin-1',
      recordsProcessed: 0,
    });
  });
});
