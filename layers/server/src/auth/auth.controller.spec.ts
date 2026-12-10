import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import type { EnvConfig } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailOtpService } from './email-otp.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

type SupertestTarget = Parameters<typeof request>[0];

describe('AuthController OAuth Callback Validation Regression (E2E)', () => {
  let app: INestApplication;

  const handleOAuthProviderCallbackMock = vi.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            handleOAuthProviderCallback: handleOAuthProviderCallbackMock,
            login: vi.fn(),
          },
        },
        {
          provide: EmailOtpService,
          useValue: {},
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    // Mirror main.ts global ValidationPipe (strict forbidNonWhitelisted: true)
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    handleOAuthProviderCallbackMock.mockReset();
  });

  it('allows GitHub RFC 9207 iss and extra query params on GET /api/v1/auth/github/callback without 400', async () => {
    handleOAuthProviderCallbackMock.mockResolvedValueOnce(
      'http://localhost:5000/auth/callback#accessToken=jwt-at&refreshToken=jwt-rt&redirect=%2Fpresets',
    );

    const response = await request(app.getHttpServer() as SupertestTarget)
      .get('/api/v1/auth/github/callback')
      .query({
        code: 'gh-code-123',
        iss: 'https://github.com/login/oauth',
        state: 'state-gh-123',
        extra_future_param: 'ignored',
      });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      'http://localhost:5000/auth/callback#accessToken=jwt-at&refreshToken=jwt-rt&redirect=%2Fpresets',
    );
    expect(handleOAuthProviderCallbackMock).toHaveBeenCalledWith('github', {
      code: 'gh-code-123',
      state: 'state-gh-123',
      error: undefined,
    });
  });

  it('allows Google RFC 9207 iss, scope, authuser, prompt and extra query params on GET /api/v1/auth/google/callback without 400', async () => {
    handleOAuthProviderCallbackMock.mockResolvedValueOnce(
      'http://localhost:5000/auth/callback#accessToken=jwt-at-g&refreshToken=jwt-rt-g&redirect=%2F',
    );

    const response = await request(app.getHttpServer() as SupertestTarget)
      .get('/api/v1/auth/google/callback')
      .query({
        state: 'state-google-123',
        iss: 'https://accounts.google.com',
        code: 'google-code-123',
        scope: 'email profile openid',
        authuser: '1',
        prompt: 'consent',
        future_google_param: 'ok',
      });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      'http://localhost:5000/auth/callback#accessToken=jwt-at-g&refreshToken=jwt-rt-g&redirect=%2F',
    );
    expect(handleOAuthProviderCallbackMock).toHaveBeenCalledWith('google', {
      code: 'google-code-123',
      state: 'state-google-123',
      error: undefined,
    });
  });

  it('redirects 302 to portal error when callback is missing code/state', async () => {
    handleOAuthProviderCallbackMock.mockResolvedValueOnce(
      'http://localhost:5000/auth/callback?error=invalid_callback_params&provider=github&redirect=%2F',
    );

    const response = await request(app.getHttpServer() as SupertestTarget).get(
      '/api/v1/auth/github/callback',
    );

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      'http://localhost:5000/auth/callback?error=invalid_callback_params&provider=github&redirect=%2F',
    );
  });

  it('keeps global forbidNonWhitelisted: true active on POST /api/v1/auth/login', async () => {
    const response = await request(app.getHttpServer() as SupertestTarget)
      .post('/api/v1/auth/login')
      .send({ dev_username: 'tester', role: 'ADMIN' });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('property role should not exist');
  });
});

describe('OAuth Callback -> JwtAuthGuard -> GET /api/v1/auth/me Integration', () => {
  let app: INestApplication;
  const jwtSecret = randomBytes(32).toString('hex');
  const redisStore = new Map<string, string>();

  const mockMemberUser = {
    id: '77777777-7777-4777-8777-777777777777',
    githubId: 'gh-999',
    googleId: null,
    username: 'oauth_member',
    email: 'oauth_member@example.com',
    avatarUrl: 'https://avatars.githubusercontent.com/u/999',
    role: Role.MEMBER,
    githubAccessTokenEncrypted: 'enc:secret',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeAll(async () => {
    const configValues: Partial<EnvConfig> = {
      NODE_ENV: 'development',
      APP_URL: 'http://localhost:3000',
      API_PREFIX: 'api',
      CLIENT_PORTAL_URL: 'http://localhost:5000',
      JWT_SECRET: jwtSecret,
      JWT_EXPIRES_IN: '7d',
      GITHUB_CLIENT_ID: 'gh-cid',
      GITHUB_CLIENT_SECRET: 'gh-csecret',
      GITHUB_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/github/callback',
    };

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => configValues[key] ?? ''),
    } as unknown as ConfigService<EnvConfig, true>;

    const redisService = {
      getClient: () => ({
        get: vi.fn((k: string) => Promise.resolve(redisStore.get(k) ?? null)),
        set: vi.fn((k: string, v: string) => {
          redisStore.set(k, v);
          return Promise.resolve('OK');
        }),
      }),
      getValue: vi.fn((k: string) => Promise.resolve(redisStore.get(k) ?? null)),
      setValue: vi.fn((k: string, v: string) => {
        redisStore.set(k, v);
        return Promise.resolve();
      }),
      getJson: vi.fn((k: string) => {
        const raw = redisStore.get(k);
        return Promise.resolve(raw ? (JSON.parse(raw) as unknown) : null);
      }),
      setJson: vi.fn((k: string, v: unknown) => {
        redisStore.set(k, JSON.stringify(v));
        return Promise.resolve();
      }),
      del: vi.fn((k: string) => Promise.resolve(redisStore.delete(k) ? 1 : 0)),
    } as unknown as RedisService;

    const prismaService = {
      user: {
        findUnique: vi.fn().mockResolvedValue(mockMemberUser),
        update: vi.fn().mockResolvedValue(mockMemberUser),
      },
    } as unknown as PrismaService;

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.registerAsync({
          useFactory: () => ({
            secret: jwtSecret,
            signOptions: { expiresIn: '7d' },
          }),
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: ConfigService, useValue: configService },
        { provide: RedisService, useValue: redisService },
        { provide: PrismaService, useValue: prismaService },
        {
          provide: TokenCryptoService,
          useValue: { encrypt: (v: string) => `enc:${v}` },
        },
        { provide: EmailOtpService, useValue: {} },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('verifies OAuth callback accessToken through real JwtAuthGuard on GET /api/v1/auth/me (200 OK)', async () => {
    const authService = app.get(AuthService);
    const authorizeUrl = await authService.createGitHubAuthorizeUrl('/presets');
    const state = new URL(authorizeUrl).searchParams.get('state')!;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'gh-token-1' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 999,
            login: 'oauth_member',
            email: 'oauth_member@example.com',
            avatar_url: 'https://avatars.githubusercontent.com/u/999',
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const callbackResponse = await request(app.getHttpServer() as SupertestTarget)
      .get('/api/v1/auth/github/callback')
      .query({ code: 'gh-code', state, iss: 'https://github.com/login/oauth' });

    vi.unstubAllGlobals();

    expect(callbackResponse.status).toBe(302);
    const location = callbackResponse.headers.location as string;
    const fragment = new URLSearchParams(location.split('#')[1]);
    const accessToken = fragment.get('accessToken')!;
    expect(accessToken).toBeTruthy();

    const meResponse = await request(app.getHttpServer() as SupertestTarget)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(meResponse.status).toBe(200);
    expect(meResponse.body).toMatchObject({
      id: mockMemberUser.id,
      username: 'oauth_member',
      role: Role.MEMBER,
    });
  });
});
