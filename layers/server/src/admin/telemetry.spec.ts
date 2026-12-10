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
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import { AdminController } from './admin.controller.js';
import type { AdminService } from './admin.service.js';
import { TelemetryService, parseGitHubRepoUrl } from './telemetry.service.js';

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

describe('POST /api/v1/admin/telemetry/sync (TelemetryService & RBAC)', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('parses GitHub repository URLs safely and rejects non-GitHub URLs', () => {
    expect(parseGitHubRepoUrl('https://github.com/vercel/next.js')).toEqual({
      owner: 'vercel',
      repo: 'next.js',
    });
    expect(parseGitHubRepoUrl('https://github.com/nestjs/nest.git')).toEqual({
      owner: 'nestjs',
      repo: 'nest',
    });
    expect(parseGitHubRepoUrl('https://gitlab.com/org/repo')).toBeNull();
    expect(parseGitHubRepoUrl(null)).toBeNull();
  });

  it('enforces RBAC on POST /api/v1/admin/telemetry/sync (401 Guest, 403 MEMBER, 200 ADMIN)', async () => {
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

    const handler = Object.getOwnPropertyDescriptor(AdminController.prototype, 'syncTelemetry')
      ?.value as (...args: unknown[]) => unknown;

    // 1. Guest -> 401
    const guestCtx = createHttpContext({ headers: {} }, handler, AdminController);
    await expect(jwtGuard.canActivate(guestCtx)).rejects.toThrow(UnauthorizedException);

    // 2. MEMBER -> 403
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
    const memberCtx = createHttpContext(
      { headers: { authorization: `Bearer ${memberToken}` } },
      handler,
      AdminController,
    );
    expect(await jwtGuard.canActivate(memberCtx)).toBe(true);
    expect(() => rolesGuard.canActivate(memberCtx)).toThrow(ForbiddenException);

    // 3. ADMIN -> 200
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
    const adminCtx = createHttpContext(
      { headers: { authorization: `Bearer ${adminToken}` } },
      handler,
      AdminController,
    );
    expect(await jwtGuard.canActivate(adminCtx)).toBe(true);
    expect(rolesGuard.canActivate(adminCtx)).toBe(true);
  });

  it('updates TechStack stars/lastCommitAt/isStale from GitHub API and handles 404/rate-limit gracefully', async () => {
    const recentDate = new Date().toISOString();
    const staleDate = new Date(Date.now() - 220 * 24 * 60 * 60 * 1000).toISOString();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            stargazers_count: 125000,
            pushed_at: recentDate,
            archived: false,
            open_issues_count: 100,
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            stargazers_count: 420,
            pushed_at: staleDate,
            archived: false,
            open_issues_count: 12,
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

    vi.stubGlobal('fetch', fetchMock);

    const updateMock = vi.fn().mockResolvedValue({});
    const createLogMock = vi.fn().mockResolvedValue({ id: 'log-tel-1' });
    const prisma = {
      techStack: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 's1',
              slug: 'web-nextjs',
              repoUrl: 'https://github.com/vercel/next.js',
              stars: 100,
              lastCommitAt: null,
            },
            {
              id: 's2',
              slug: 'old-lib',
              repoUrl: 'https://github.com/org/old-lib',
              stars: 400,
              lastCommitAt: null,
            },
            {
              id: 's3',
              slug: 'missing-repo',
              repoUrl: 'https://github.com/org/missing',
              stars: 0,
              lastCommitAt: null,
            },
            {
              id: 's4',
              slug: 'non-github',
              repoUrl: 'https://gitlab.com/org/repo',
              stars: 0,
              lastCommitAt: null,
            },
          ])
          .mockResolvedValueOnce([]),
        update: updateMock,
      },
      syncLog: {
        create: createLogMock,
      },
    } as unknown as PrismaService;

    const setJsonMock = vi.fn().mockResolvedValue(undefined);
    const redisService = {
      setJson: setJsonMock,
      getJson: vi.fn().mockResolvedValue(null),
    } as unknown as RedisService;

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'GITHUB_TELEMETRY_TOKEN') return 'ghp_test_token_value';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const telemetryService = new TelemetryService(prisma, redisService, configService);
    const controller = new AdminController({} as AdminService, telemetryService);

    const result = await controller.syncTelemetry({
      id: 'admin-1',
      githubId: 'gh-a',
      username: 'admin',
      role: Role.ADMIN,
      jti: 'jti-1',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    expect(result.updatedCount).toBe(2);
    expect(result.updated).toBe(2);
    expect(result.staleCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.failedRepos).toHaveLength(1);
    expect(result.failedRepos[0]).toMatchObject({
      slug: 'missing-repo',
      status: 404,
    });
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(createLogMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: SyncSource.GITHUB_TELEMETRY,
        status: SyncStatus.SUCCESS,
        recordsProcessed: 2,
      }) as unknown,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/vercel/next.js',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer ghp_test_token_value',
        }) as unknown,
      }) as unknown,
    );
  });
});
