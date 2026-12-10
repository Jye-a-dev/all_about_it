import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  Logger,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { type Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type Preset, Role, type User } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import { type EnvConfig, validateEnv } from '../config/env.validation.js';
import { UpdateSkillProgressDto } from '../modules/skills/dto/skills.dto.js';
import { SkillsService } from '../modules/skills/skills.service.js';
import { PresetsService } from '../presets/presets.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import {
  AUTH_REFRESH_USED_PREFIX,
  AUTH_USER_REVOKED_BEFORE_PREFIX,
} from './auth.constants.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedUser, JwtPayload } from './auth.types.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

function createHttpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

const validProdEnvBase = {
  NODE_ENV: 'production',
  PORT: '3000',
  SERVER_PORT: '3000',
  APP_URL: 'https://api.allaboutit.dev',
  API_PREFIX: 'api',
  SWAGGER_PATH: 'docs',
  CORS_ALLOWED_ORIGINS: 'https://allaboutit.dev',
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgresql://user:secret@postgres:5432/allaboutit',
  DIRECT_URL: 'postgresql://user:secret@postgres:5432/allaboutit',
  REDIS_URL: 'redis://redis:6379/0',
  JWT_SECRET: 'a'.repeat(32),
  GITHUB_CLIENT_ID: 'gh-client-id',
  GITHUB_CLIENT_SECRET: 'gh-client-secret',
  GOOGLE_CLIENT_ID: 'google-client-id',
  GOOGLE_CLIENT_SECRET: 'google-client-secret',
  SMTP_USER: 'noreply@allaboutit.dev',
  SMTP_PASS: 'smtp-app-password',
  TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
  GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
  GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-id',
  EMBEDDING_API_KEY: 'prod-embed-key',
};

describe('Security Stage 2 Audit (T-018)', () => {
  describe('1. AES-256-GCM TokenCryptoService', () => {
    it('uses random IVs (distinct ciphertexts for identical plaintext) and rejects tampered or wrong-key decryption cleanly', () => {
      const keyA = randomBytes(32).toString('hex');
      const keyB = randomBytes(32).toString('hex');
      const serviceA = new TokenCryptoService({
        get: () => keyA,
      } as unknown as ConfigService<EnvConfig, true>);
      const serviceB = new TokenCryptoService({
        get: () => keyB,
      } as unknown as ConfigService<EnvConfig, true>);

      const plainText = 'gho_super_secret_oauth_token_12345';
      const cipher1 = serviceA.encrypt(plainText);
      const cipher2 = serviceA.encrypt(plainText);

      expect(cipher1).not.toBe(cipher2);
      expect(serviceA.decrypt(cipher1)).toBe(plainText);
      expect(serviceA.decrypt(cipher2)).toBe(plainText);

      // Wrong key must throw without leaking key or plaintext
      try {
        serviceB.decrypt(cipher1);
        expect.unreachable('Expected decryption with wrong key to fail');
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).not.toContain(plainText);
        expect(msg).not.toContain(keyA);
        expect(msg).not.toContain(keyB);
      }

      // 1-byte tampered ciphertext must throw cleanly
      const parts = cipher1.split(':');
      const tamperedCipher = Buffer.from(parts[3] ?? '', 'base64');
      tamperedCipher[0] = (tamperedCipher[0] ?? 0) ^ 0x01;
      const modifiedPayload = [parts[0], parts[1], parts[2], tamperedCipher.toString('base64')].join(':');
      expect(() => serviceA.decrypt(modifiedPayload)).toThrow('Failed to decrypt token payload');
    });
  });

  describe('2. Refresh Token Rotation & Reuse Detection', () => {
    const jwtSecret = randomBytes(32).toString('hex');
    const jwtService = new JwtService();
    let redisStore: Map<string, string>;
    let authService: AuthService;
    let jwtGuard: JwtAuthGuard;
    let mockUser: User;

    beforeEach(() => {
      redisStore = new Map<string, string>();
      mockUser = {
        id: '11111111-1111-4111-8111-111111111111',
        githubId: 'dev:stage2',
        googleId: null,
        username: 'stage2_user',
        email: 'stage2@dev.local',
        avatarUrl: null,
        role: Role.MEMBER,
        githubAccessTokenEncrypted: 'v1:never_exposed',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      };

      const prismaService = {
        user: {
          upsert: vi.fn().mockResolvedValue(mockUser),
          findUnique: vi.fn().mockResolvedValue(mockUser),
        },
      } as unknown as PrismaService;

      const redisService = {
        getValue: vi.fn((key: string) => Promise.resolve(redisStore.get(key) ?? null)),
        setValue: vi.fn((key: string, value: string) => {
          redisStore.set(key, value);
          return Promise.resolve();
        }),
        getClient: () => ({
          get: vi.fn((key: string) => Promise.resolve(redisStore.get(key) ?? null)),
          set: vi.fn((key: string, value: string) => {
            redisStore.set(key, value);
            return Promise.resolve('OK');
          }),
        }),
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
        encrypt: vi.fn((v: string) => v),
        decrypt: vi.fn((v: string) => v),
      } as unknown as TokenCryptoService;

      authService = new AuthService(
        prismaService,
        redisService,
        jwtService,
        configService,
        tokenCryptoService,
      );

      const reflector = {
        getAllAndOverride: vi.fn(() => false),
      } as unknown as Reflector;
      jwtGuard = new JwtAuthGuard(reflector, jwtService, configService, redisService, prismaService);
    });

    it('detects replayed refresh token, logs userId-only WARN, and revokes all active sessions via revoked_before', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

      const initial = await authService.login({ dev_username: 'stage2_user' });
      const initialRefreshPayload = await jwtService.verifyAsync<JwtPayload>(initial.refreshToken, {
        secret: jwtSecret,
      });

      const rotated = await authService.refresh(initial.refreshToken);
      expect(redisStore.get(`${AUTH_REFRESH_USED_PREFIX}${initialRefreshPayload.jti}`)).toBe(
        mockUser.id,
      );

      // Replay the old refresh token -> must throw 401 REFRESH_TOKEN_REUSED and set revoked_before
      await expect(authService.refresh(initial.refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(redisStore.has(`${AUTH_USER_REVOKED_BEFORE_PREFIX}${mockUser.id}`)).toBe(true);

      // Security WARN log contains userId and never leaks the raw token
      const reuseWarnings = warnSpy.mock.calls
        .map((args) => String(args[0]))
        .filter((msg) => msg.includes('REFRESH_TOKEN_REUSED'));
      expect(reuseWarnings.length).toBe(1);
      expect(reuseWarnings[0]).toContain(mockUser.id);
      expect(reuseWarnings[0]).not.toContain(initial.refreshToken);
      warnSpy.mockRestore();

      // Newly issued accessToken and refreshToken from before reuse detection are now invalid
      await expect(
        jwtGuard.canActivate(
          createHttpContext({ headers: { authorization: `Bearer ${rotated.accessToken}` } }),
        ),
      ).rejects.toThrow(UnauthorizedException);
      await expect(authService.refresh(rotated.refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('3. Production Fail-Fast for DEV_* & Dev Auth Bypass', () => {
    it('fails fast in production when DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD, or DEV_BASIC_PASSWORD is set', () => {
      const secret = 'super_secret_dev_basic_password_value';
      try {
        validateEnv({
          ...validProdEnvBase,
          DEV_BASIC_PASSWORD: secret,
        });
        expect.unreachable('Expected validateEnv to throw for DEV_BASIC_PASSWORD in production');
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).toContain('DEV_BASIC_PASSWORD');
        expect(msg).not.toContain(secret);
      }

      expect(() =>
        validateEnv({
          ...validProdEnvBase,
          DEV_ADMIN_EMAIL: 'admin@allaboutit.local',
        }),
      ).toThrow(/DEV_ADMIN_EMAIL/);
    });
  });

  describe('4. Anti-IDOR Enforcement (Presets & SkillProgress)', () => {
    it('blocks User B from reading, updating, or deleting User A preset with 403 Forbidden', async () => {
      const userA: AuthenticatedUser = {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        githubId: 'gh-a',
        username: 'user_a',
        role: Role.MEMBER,
        jti: 'jti-a',
        exp: 9999999999,
      };
      const userB: AuthenticatedUser = {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        githubId: 'gh-b',
        username: 'user_b',
        role: Role.MEMBER,
        jti: 'jti-b',
        exp: 9999999999,
      };
      const presetA: Preset = {
        id: '33333333-3333-4333-8333-333333333333',
        ownerId: userA.id,
        title: 'User A Secret Architecture',
        field: 'Web',
        domain: 'FinTech',
        scale: 'ĐATN',
        selectedLayersJson: { server: 'server-nestjs' },
        generatedEnv: 'SERVER_PORT=3000\n',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const findManyMock = vi.fn().mockResolvedValue([]);
      const findUniqueMock = vi.fn().mockResolvedValue(presetA);
      const updateMock = vi.fn();
      const deleteMock = vi.fn();
      const prisma = {
        preset: {
          findMany: findManyMock,
          findUnique: findUniqueMock,
          update: updateMock,
          delete: deleteMock,
        },
      } as unknown as PrismaService;

      const presetsService = new PresetsService(prisma);

      await presetsService.findAllForUser(userB, {});
      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ ownerId: userB.id }) as unknown,
        }) as unknown,
      );

      await expect(presetsService.findOneForUser(presetA.id, userB)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(
        presetsService.update(presetA.id, userB, { title: 'Hijacked' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(presetsService.remove(presetA.id, userB)).rejects.toThrow(ForbiddenException);
      expect(updateMock).not.toHaveBeenCalled();
      expect(deleteMock).not.toHaveBeenCalled();
    });

    it('rejects spoofed userId/ownerId in UpdateSkillProgressDto (400) and scopes SkillProgress to currentUser.id', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          {
            nodeId: '550e8400-e29b-41d4-a716-446655440000',
            completed: true,
            userId: 'other-user-id',
          },
          { type: 'body', metatype: UpdateSkillProgressDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          {
            nodeId: '550e8400-e29b-41d4-a716-446655440000',
            completed: true,
            ownerId: 'other-user-id',
          },
          { type: 'body', metatype: UpdateSkillProgressDto },
        ),
      ).rejects.toThrow(BadRequestException);

      const upsertMock = vi.fn().mockResolvedValue({
        nodeId: '550e8400-e29b-41d4-a716-446655440000',
        completed: true,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      const prisma = {
        skillNode: {
          findUnique: vi.fn().mockResolvedValue({ id: '550e8400-e29b-41d4-a716-446655440000' }),
          count: vi.fn().mockResolvedValue(10),
        },
        userSkillProgress: {
          upsert: upsertMock,
          count: vi.fn().mockResolvedValue(1),
        },
      } as unknown as PrismaService;
      const redis = {
        del: vi.fn().mockResolvedValue(1),
      } as unknown as RedisService;

      const skillsService = new SkillsService(prisma, redis);
      const currentUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      await skillsService.updateProgress(currentUserId, {
        nodeId: '550e8400-e29b-41d4-a716-446655440000',
        completed: true,
      });

      expect(upsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_nodeId: {
              userId: currentUserId,
              nodeId: '550e8400-e29b-41d4-a716-446655440000',
            },
          },
          create: expect.objectContaining({ userId: currentUserId }) as unknown,
        }) as unknown,
      );
    });
  });
});
