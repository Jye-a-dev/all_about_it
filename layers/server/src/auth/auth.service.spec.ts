import { randomBytes } from 'node:crypto';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, type User } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import { AUTH_BLACKLIST_PREFIX } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import type { JwtPayload } from './auth.types.js';

describe('AuthService', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  let redisStore: Map<string, string>;
  let authService: AuthService;
  let mockUser: User;

  beforeEach(() => {
    redisStore = new Map<string, string>();
    mockUser = {
      id: '11111111-1111-4111-8111-111111111111',
      githubId: 'dev:tester',
      username: 'tester',
      email: 'tester@dev.local',
      avatarUrl: null,
      role: Role.MEMBER,
      githubAccessTokenEncrypted: 'v1:encrypted_secret_should_never_leak',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    const prismaService = {
      user: {
        upsert: vi.fn().mockResolvedValue(mockUser),
        findUnique: vi.fn().mockResolvedValue(mockUser),
      },
    } as unknown as PrismaService;

    const redisClient = {
      get: vi.fn((key: string) => Promise.resolve(redisStore.get(key) ?? null)),
      set: vi.fn((key: string, value: string) => {
        redisStore.set(key, value);
        return Promise.resolve('OK');
      }),
    };

    const redisService = {
      getClient: () => redisClient,
      getJson: vi.fn((key: string) => {
        const raw = redisStore.get(key);
        return Promise.resolve(raw ? (JSON.parse(raw) as unknown) : null);
      }),
      setJson: vi.fn((key: string, value: unknown) => {
        redisStore.set(key, JSON.stringify(value));
        return Promise.resolve();
      }),
      del: vi.fn((key: string) => Promise.resolve(redisStore.delete(key) ? 1 : 0)),
    } as unknown as RedisService;

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '7d';
        if (key === 'NODE_ENV') return 'development';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const tokenCryptoService = {
      encrypt: vi.fn((v: string) => `enc:${v}`),
      decrypt: vi.fn((v: string) => v.replace(/^enc:/, '')),
    } as unknown as TokenCryptoService;

    authService = new AuthService(
      prismaService,
      redisService,
      jwtService,
      configService,
      tokenCryptoService,
    );
  });

  it('issues JWT pair and sanitized user on dev_username login', async () => {
    const result = await authService.login({ dev_username: 'tester' });

    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.tokenType).toBe('Bearer');
    expect(result.user.role).toBe(Role.MEMBER);
    expect(result.user).not.toHaveProperty('githubAccessTokenEncrypted');

    const decoded = await jwtService.verifyAsync<JwtPayload>(result.accessToken, {
      secret: jwtSecret,
    });
    expect(decoded.sub).toBe(mockUser.id);
    expect(decoded.role).toBe(Role.MEMBER);
    expect(decoded.type).toBe('access');
  });

  it('blocks dev_username login in production', async () => {
    const prodConfigService = {
      get: vi.fn((key: keyof EnvConfig) => (key === 'NODE_ENV' ? 'production' : '')),
    } as unknown as ConfigService<EnvConfig, true>;

    const prodAuthService = new AuthService(
      {} as PrismaService,
      {} as RedisService,
      jwtService,
      prodConfigService,
      {} as TokenCryptoService,
    );

    await expect(prodAuthService.login({ dev_username: 'tester' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('blacklists access and refresh jti on logout', async () => {
    const tokens = await authService.login({ dev_username: 'tester' });
    const accessPayload = await jwtService.verifyAsync<JwtPayload>(tokens.accessToken, {
      secret: jwtSecret,
    });
    const refreshPayload = await jwtService.verifyAsync<JwtPayload>(tokens.refreshToken, {
      secret: jwtSecret,
    });

    const logoutResult = await authService.logout(
      {
        id: accessPayload.sub,
        githubId: accessPayload.githubId,
        username: accessPayload.username,
        role: accessPayload.role,
        jti: accessPayload.jti,
        exp: accessPayload.exp ?? Math.floor(Date.now() / 1000) + 3600,
      },
      tokens.refreshToken,
    );

    expect(logoutResult).toEqual({ loggedOut: true });
    expect(redisStore.has(`${AUTH_BLACKLIST_PREFIX}${accessPayload.jti}`)).toBe(true);
    expect(redisStore.has(`${AUTH_BLACKLIST_PREFIX}${refreshPayload.jti}`)).toBe(true);
  });

  it('rotates refresh token and rejects reuse of old refresh token', async () => {
    const initial = await authService.login({ dev_username: 'tester' });
    const rotated = await authService.refresh(initial.refreshToken);

    expect(rotated.accessToken).not.toBe(initial.accessToken);
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    await expect(authService.refresh(initial.refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('never exposes githubAccessTokenEncrypted in getMe response', async () => {
    const profile = await authService.getMe(mockUser.id);
    expect(profile.id).toBe(mockUser.id);
    expect(profile).not.toHaveProperty('githubAccessTokenEncrypted');
  });
});
