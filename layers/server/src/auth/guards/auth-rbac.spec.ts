import { randomBytes } from 'node:crypto';
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { type Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../../config/env.validation.js';
import type { RedisService } from '../../redis/redis.service.js';
import { AUTH_BLACKLIST_PREFIX } from '../auth.constants.js';
import type { AuthenticatedUser } from '../auth.types.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { assertOwnership } from '../helpers/ownership.helper.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

function createExecutionContext(
  request: Record<string, unknown>,
  handler = () => {},
  cls = class {},
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard, RolesGuard, and assertOwnership', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();

  it('allows @Public() routes without Authorization header', async () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => key === IS_PUBLIC_KEY),
    } as unknown as Reflector;
    const configService = { get: () => jwtSecret } as unknown as ConfigService<EnvConfig, true>;
    const redisService = { getClient: () => ({ get: vi.fn() }) } as unknown as RedisService;

    const guard = new JwtAuthGuard(reflector, jwtService, configService, redisService);
    const allowed = await guard.canActivate(createExecutionContext({ headers: {} }));

    expect(allowed).toBe(true);
  });

  it('rejects blacklisted tokens with 401 Unauthorized', async () => {
    const token = await jwtService.signAsync(
      {
        sub: 'user-1',
        githubId: 'dev:member',
        username: 'member',
        role: Role.MEMBER,
        jti: 'revoked-jti',
        type: 'access',
      },
      { secret: jwtSecret, expiresIn: '1h' },
    );

    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    const configService = { get: () => jwtSecret } as unknown as ConfigService<EnvConfig, true>;
    const redisService = {
      getClient: () => ({
        get: vi.fn((key: string) =>
          Promise.resolve(key === `${AUTH_BLACKLIST_PREFIX}revoked-jti` ? '1' : null),
        ),
      }),
    } as unknown as RedisService;

    const guard = new JwtAuthGuard(reflector, jwtService, configService, redisService);
    const ctx = createExecutionContext({ headers: { authorization: `Bearer ${token}` } });

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('enforces @Roles(Role.ADMIN): denies MEMBER (403) and allows ADMIN (200)', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === ROLES_KEY) return [Role.ADMIN];
        return undefined;
      }),
    } as unknown as Reflector;

    const rolesGuard = new RolesGuard(reflector);

    const memberCtx = createExecutionContext({
      user: {
        id: 'u1',
        githubId: 'dev:m',
        username: 'm',
        role: Role.MEMBER,
        jti: 'j1',
        exp: 9999999999,
      } satisfies AuthenticatedUser,
    });
    expect(() => rolesGuard.canActivate(memberCtx)).toThrow(ForbiddenException);

    const adminCtx = createExecutionContext({
      user: {
        id: 'u2',
        githubId: 'dev:a',
        username: 'a',
        role: Role.ADMIN,
        jti: 'j2',
        exp: 9999999999,
      } satisfies AuthenticatedUser,
    });
    expect(rolesGuard.canActivate(adminCtx)).toBe(true);
  });

  it('enforces assertOwnership on personal resources', () => {
    const member: AuthenticatedUser = {
      id: 'owner-1',
      githubId: 'dev:m',
      username: 'm',
      role: Role.MEMBER,
      jti: 'j1',
      exp: 9999999999,
    };
    const admin: AuthenticatedUser = {
      ...member,
      id: 'admin-1',
      role: Role.ADMIN,
    };

    expect(() => assertOwnership('owner-1', member)).not.toThrow();
    expect(() => assertOwnership('owner-2', member)).toThrow(ForbiddenException);
    expect(() => assertOwnership('owner-2', admin, false)).toThrow(ForbiddenException);
    expect(() => assertOwnership('owner-2', admin, true)).not.toThrow();
  });
});
