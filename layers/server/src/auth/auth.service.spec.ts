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
      googleId: null,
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

  it('issues valid ADMIN JWT pair in development without creating duplicate admin users', async () => {
    const existingAdmin: User = {
      ...mockUser,
      id: '22222222-2222-4222-8222-222222222222',
      githubId: 'admin-gh-1',
      username: 'root-admin',
      email: 'admin@allaboutit.local',
      role: Role.ADMIN,
    };

    const findUnique = vi.fn().mockResolvedValue(existingAdmin);
    const findFirst = vi.fn();
    const create = vi.fn();

    const prismaService = {
      user: { findUnique, findFirst, create },
    } as unknown as PrismaService;

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '7d';
        if (key === 'NODE_ENV') return 'development';
        if (key === 'DEV_ADMIN_EMAIL') return 'admin@allaboutit.local';
        if (key === 'DEV_ADMIN_PASSWORD') return 'local-dev-pass-123';
        if (key === 'TEST_ADMIN_GITHUB_ID') return 'admin-gh-1';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const devAuthService = new AuthService(
      prismaService,
      {} as RedisService,
      jwtService,
      configService,
      {} as TokenCryptoService,
    );

    const result = await devAuthService.login({
      email: '  ADMIN@AllAboutIT.local ',
      password: 'local-dev-pass-123',
    });

    expect(result.user.role).toBe(Role.ADMIN);
    expect(result.user.id).toBe(existingAdmin.id);
    expect(create).not.toHaveBeenCalled();

    const decoded = await jwtService.verifyAsync<JwtPayload>(result.accessToken, {
      secret: jwtSecret,
    });
    expect(decoded.sub).toBe(existingAdmin.id);
    expect(decoded.role).toBe(Role.ADMIN);
    expect(decoded.type).toBe('access');
  });

  it('rejects dev admin bypass with 401 on wrong password or non-development NODE_ENV', async () => {
    const devConfigService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'NODE_ENV') return 'development';
        if (key === 'DEV_ADMIN_EMAIL') return 'admin@allaboutit.local';
        if (key === 'DEV_ADMIN_PASSWORD') return 'local-dev-pass-123';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const devAuthService = new AuthService(
      {} as PrismaService,
      {} as RedisService,
      jwtService,
      devConfigService,
      {} as TokenCryptoService,
    );

    await expect(
      devAuthService.login({
        email: 'admin@allaboutit.local',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(UnauthorizedException);

    for (const nonDevEnv of ['production', 'test', 'staging', ''] as const) {
      const nonDevConfigService = {
        get: vi.fn((key: keyof EnvConfig) => {
          if (key === 'NODE_ENV') return nonDevEnv;
          if (key === 'DEV_ADMIN_EMAIL') return 'admin@allaboutit.local';
          if (key === 'DEV_ADMIN_PASSWORD') return 'local-dev-pass-123';
          return '';
        }),
      } as unknown as ConfigService<EnvConfig, true>;

      const nonDevAuthService = new AuthService(
        {} as PrismaService,
        {} as RedisService,
        jwtService,
        nonDevConfigService,
        {} as TokenCryptoService,
      );

      await expect(
        nonDevAuthService.login({
          email: 'admin@allaboutit.local',
          password: 'local-dev-pass-123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    }
  });

  it('sanitizes OAuth redirect paths to prevent Open Redirects and loops', () => {
    expect(authService.sanitizeRedirectPath('/presets')).toBe('/presets');
    expect(authService.sanitizeRedirectPath('/calculator?step=2')).toBe('/calculator?step=2');
    expect(authService.sanitizeRedirectPath('https://evil.com')).toBe('/');
    expect(authService.sanitizeRedirectPath('//evil.com')).toBe('/');
    expect(authService.sanitizeRedirectPath('/\\evil.com')).toBe('/');
    expect(authService.sanitizeRedirectPath('/presets\nX-Injected: 1')).toBe('/');
    expect(authService.sanitizeRedirectPath('/auth/callback')).toBe('/');
    expect(authService.sanitizeRedirectPath('/401?redirect=/presets')).toBe('/');
    expect(authService.sanitizeRedirectPath('/403')).toBe('/');
    expect(authService.sanitizeRedirectPath('/429')).toBe('/');
    expect(authService.sanitizeRedirectPath('/500')).toBe('/');
    expect(authService.sanitizeRedirectPath(undefined)).toBe('/');
  });

  it('redirects to portal error when OAuth client ID is not configured', async () => {
    const missingConfig = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'CLIENT_PORTAL_URL') return 'http://localhost:5000';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const unconfiguredAuthService = new AuthService(
      {} as PrismaService,
      (authService as unknown as { redisService: RedisService }).redisService,
      jwtService,
      missingConfig,
      {} as TokenCryptoService,
    );

    const ghRedirect = await unconfiguredAuthService.createGitHubAuthorizeUrl('/presets');
    expect(ghRedirect).toBe(
      'http://localhost:5000/auth/callback?error=oauth_not_configured&provider=github&redirect=%2Fpresets',
    );

    const googleRedirect = await unconfiguredAuthService.createGoogleAuthorizeUrl('https://evil.com');
    expect(googleRedirect).toBe(
      'http://localhost:5000/auth/callback?error=oauth_not_configured&provider=google&redirect=%2F',
    );
  });

  it('handles OAuth callback errors (access_denied, invalid_state, missing params) via 302 portal redirect', async () => {
    const oauthConfig = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '7d';
        if (key === 'APP_URL') return 'http://localhost:3000';
        if (key === 'API_PREFIX') return 'api';
        if (key === 'CLIENT_PORTAL_URL') return 'http://localhost:5000';
        if (key === 'GITHUB_CLIENT_ID') return 'gh-cid';
        if (key === 'GITHUB_CLIENT_SECRET') return 'gh-csecret';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const oauthService = new AuthService(
      {} as PrismaService,
      (authService as unknown as { redisService: RedisService }).redisService,
      jwtService,
      oauthConfig,
      {} as TokenCryptoService,
    );

    const authorizeUrl = await oauthService.createGitHubAuthorizeUrl('/presets');
    const state = new URL(authorizeUrl).searchParams.get('state')!;

    const deniedRedirect = await oauthService.handleOAuthProviderCallback('github', {
      error: 'access_denied',
      state,
    });
    expect(deniedRedirect).toBe(
      'http://localhost:5000/auth/callback?error=access_denied&provider=github&redirect=%2Fpresets',
    );

    const expiredRedirect = await oauthService.handleOAuthProviderCallback('github', {
      code: 'some-code',
      state,
    });
    expect(expiredRedirect).toBe(
      'http://localhost:5000/auth/callback?error=invalid_state&provider=github&redirect=%2F',
    );

    const missingParamsRedirect = await oauthService.handleOAuthProviderCallback('google', {});
    expect(missingParamsRedirect).toBe(
      'http://localhost:5000/auth/callback?error=invalid_callback_params&provider=google&redirect=%2F',
    );
  });

  it('links GitHub account by verified email and redirects with hash fragment tokens', async () => {
    const existingByEmail: User = {
      ...mockUser,
      id: '55555555-5555-4555-8555-555555555555',
      githubId: null,
      googleId: 'google-existing-1',
      username: 'shared_member',
      email: 'shared@example.com',
      role: Role.MEMBER,
      githubAccessTokenEncrypted: null,
    };

    const linkedUser: User = {
      ...existingByEmail,
      githubId: '998877',
      githubAccessTokenEncrypted: 'enc:gh-access-1',
    };

    const updateSpy = vi.fn().mockResolvedValue(linkedUser);
    const prismaService = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(existingByEmail),
        update: updateSpy,
      },
    } as unknown as PrismaService;

    const ghConfig = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '7d';
        if (key === 'APP_URL') return 'http://localhost:3000';
        if (key === 'API_PREFIX') return 'api';
        if (key === 'CLIENT_PORTAL_URL') return 'http://localhost:5000';
        if (key === 'GITHUB_CLIENT_ID') return 'gh-cid';
        if (key === 'GITHUB_CLIENT_SECRET') return 'gh-csecret';
        if (key === 'GITHUB_CALLBACK_URL') return 'http://localhost:3000/api/v1/auth/github/callback';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const ghAuthService = new AuthService(
      prismaService,
      (authService as unknown as { redisService: RedisService }).redisService,
      jwtService,
      ghConfig,
      (authService as unknown as { tokenCryptoService: TokenCryptoService }).tokenCryptoService,
    );

    const authorizeUrl = await ghAuthService.createGitHubAuthorizeUrl('/presets');
    const parsedAuthorize = new URL(authorizeUrl);
    expect(parsedAuthorize.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/v1/auth/github/callback',
    );
    const state = parsedAuthorize.searchParams.get('state')!;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'gh-access-1' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 998877,
            login: 'shared_gh',
            email: null,
            avatar_url: 'https://avatars.githubusercontent.com/u/998877',
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { email: 'shared@example.com', primary: true, verified: true },
          ]),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const redirectUrl = await ghAuthService.handleOAuthProviderCallback('github', {
      code: 'gh-code-1',
      state,
    });
    vi.unstubAllGlobals();

    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(redirectUrl.startsWith('http://localhost:5000/auth/callback#')).toBe(true);
    const fragment = new URLSearchParams(redirectUrl.split('#')[1]);
    expect(fragment.get('accessToken')).toBeTruthy();
    expect(fragment.get('refreshToken')).toBeTruthy();
    expect(fragment.get('redirect')).toBe('/presets');
  });

  it('creates Google OAuth authorize URL and handles Google callback with MEMBER role', async () => {
    const googleUser: User = {
      ...mockUser,
      id: '33333333-3333-4333-8333-333333333333',
      githubId: null,
      googleId: 'google-sub-123',
      username: 'google_user',
      email: 'google_user@example.com',
      role: Role.MEMBER,
      githubAccessTokenEncrypted: null,
    };

    const prismaService = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(googleUser),
      },
    } as unknown as PrismaService;

    const googleConfig = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'JWT_SECRET') return jwtSecret;
        if (key === 'JWT_EXPIRES_IN') return '7d';
        if (key === 'APP_URL') return 'http://localhost:3000';
        if (key === 'API_PREFIX') return 'api';
        if (key === 'CLIENT_PORTAL_URL') return 'http://localhost:5000';
        if (key === 'GOOGLE_CLIENT_ID') return 'google-cid';
        if (key === 'GOOGLE_CLIENT_SECRET') return 'google-csecret';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    const googleAuthService = new AuthService(
      prismaService,
      (authService as unknown as { redisService: RedisService }).redisService,
      jwtService,
      googleConfig,
      {} as TokenCryptoService,
    );

    const authorizeUrl = await googleAuthService.createGoogleAuthorizeUrl('/presets');
    const parsedUrl = new URL(authorizeUrl);
    expect(parsedUrl.origin).toBe('https://accounts.google.com');
    expect(parsedUrl.searchParams.get('client_id')).toBe('google-cid');
    const state = parsedUrl.searchParams.get('state')!;
    expect(state).toBeTruthy();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'google-at-1' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'google-sub-123',
            email: 'Google_User@Example.com',
            email_verified: true,
            name: 'Google User',
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const callbackResult = await googleAuthService.handleGoogleCallback('auth-code-1', state);
    expect(callbackResult.redirect).toBe('/presets');
    expect(callbackResult.tokens.user.role).toBe(Role.MEMBER);
    expect(callbackResult.tokens.accessToken).toBeTruthy();

    vi.unstubAllGlobals();
  });

  it('creates MEMBER user on loginWithVerifiedEmail for new email', async () => {
    const emailUser: User = {
      ...mockUser,
      id: '44444444-4444-4444-8444-444444444444',
      githubId: null,
      googleId: null,
      username: 'new_email_user',
      email: 'new_email_user@example.com',
      role: Role.MEMBER,
      githubAccessTokenEncrypted: null,
    };

    const createSpy = vi.fn().mockResolvedValue(emailUser);
    const prismaService = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        create: createSpy,
      },
    } as unknown as PrismaService;

    const emailAuthService = new AuthService(
      prismaService,
      {} as RedisService,
      jwtService,
      (authService as unknown as { configService: ConfigService<EnvConfig, true> }).configService,
      {} as TokenCryptoService,
    );

    const result = await emailAuthService.loginWithVerifiedEmail('New_Email_User@Example.COM');
    expect(result.user.role).toBe(Role.MEMBER);
    expect(createSpy).toHaveBeenCalledTimes(1);
    const createArg = createSpy.mock.calls[0]?.[0] as {
      data: { email: string; role: Role };
    };
    expect(createArg.data.email).toBe('new_email_user@example.com');
    expect(createArg.data.role).toBe(Role.MEMBER);
  });
});
