import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { Role, type User } from '@prisma/client';
import { TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import type { EnvConfig } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import {
  AUTH_BLACKLIST_PREFIX,
  AUTH_OAUTH_STATE_PREFIX,
  AUTH_OAUTH_STATE_TTL_SECONDS,
  AUTH_REFRESH_MAX_TTL_SECONDS,
  AUTH_REFRESH_USED_PREFIX,
  AUTH_USER_REVOKED_BEFORE_PREFIX,
  GITHUB_OAUTH_SCOPE,
  GOOGLE_OAUTH_SCOPE,
} from './auth.constants.js';
import type {
  AuthTokensResponse,
  AuthenticatedUser,
  GitHubDeviceCodeResponse,
  JwtPayload,
  SanitizedUser,
} from './auth.types.js';
import type { LoginDto } from './dto/auth.dto.js';

interface GitHubUserProfile {
  id: number;
  login: string;
  email: string | null;
  avatar_url: string | null;
}

interface GitHubEmailEntry {
  email: string;
  primary: boolean;
  verified: boolean;
}

interface GitHubOAuthTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleOAuthTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

interface OAuthStatePayload {
  provider: 'github' | 'google';
  redirect: string;
  rememberMe?: boolean;
  createdAt: number;
}

const LOOP_REDIRECT_PATHS = ['/auth/callback', '/401', '/403', '/429', '/500'] as const;

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly tokenCryptoService: TokenCryptoService,
  ) {}

  sanitizeRedirectPath(rawRedirect?: string): string {
    if (!rawRedirect) return '/';
    const trimmed = rawRedirect.trim();
    if (
      trimmed.length === 0 ||
      !trimmed.startsWith('/') ||
      trimmed.startsWith('//') ||
      trimmed.includes('\\') ||
      hasControlCharacters(trimmed)
    ) {
      return '/';
    }

    try {
      const parsed = new URL(trimmed, 'http://localhost');
      if (parsed.origin !== 'http://localhost') {
        return '/';
      }
      const isLoopPath = LOOP_REDIRECT_PATHS.some(
        (loopPath) => parsed.pathname === loopPath || parsed.pathname.startsWith(`${loopPath}/`),
      );
      if (isLoopPath) {
        return '/';
      }
      return trimmed;
    } catch {
      return '/';
    }
  }

  buildPortalCallbackRedirect(
    tokens: AuthTokensResponse,
    redirectPath: string,
    rememberMe = true,
  ): string {
    const portalUrl = this.configService
      .get('CLIENT_PORTAL_URL', { infer: true })
      .replace(/\/+$/, '');
    const safeRedirect = this.sanitizeRedirectPath(redirectPath);
    const fragmentParams = new URLSearchParams({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      redirect: safeRedirect,
      rememberMe: String(rememberMe),
    });
    return `${portalUrl}/auth/callback#${fragmentParams.toString()}`;
  }

  buildPortalErrorRedirect(
    errorCode: string,
    provider: 'github' | 'google',
    redirectPath?: string,
  ): string {
    const portalUrl = this.configService
      .get('CLIENT_PORTAL_URL', { infer: true })
      .replace(/\/+$/, '');
    const safeError = /^[a-z0-9_]+$/i.test(errorCode) ? errorCode.toLowerCase() : 'oauth_callback_failed';
    const safeRedirect = this.sanitizeRedirectPath(redirectPath);
    const params = new URLSearchParams({
      error: safeError,
      provider,
      redirect: safeRedirect,
    });
    return `${portalUrl}/auth/callback?${params.toString()}`;
  }

  async createGitHubAuthorizeUrl(redirect?: string, rememberMe = true): Promise<string> {
    const clientId = (this.configService.get('GITHUB_CLIENT_ID', { infer: true }) ?? '').trim();
    if (clientId.length === 0) {
      this.logger.warn('GitHub OAuth requested but GITHUB_CLIENT_ID is not configured');
      return this.buildPortalErrorRedirect('oauth_not_configured', 'github', redirect);
    }

    const state = randomBytes(24).toString('hex');
    const safeRedirect = this.sanitizeRedirectPath(redirect);

    await this.redisService.setJson(
      `${AUTH_OAUTH_STATE_PREFIX}${state}`,
      {
        provider: 'github',
        redirect: safeRedirect,
        rememberMe,
        createdAt: Date.now(),
      } satisfies OAuthStatePayload,
      AUTH_OAUTH_STATE_TTL_SECONDS,
    );

    const redirectUri = this.buildServerCallbackUrl('github');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: GITHUB_OAUTH_SCOPE,
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleGitHubCallback(
    code: string,
    state: string,
  ): Promise<{ tokens: AuthTokensResponse; redirect: string; rememberMe: boolean }> {
    const storedState = await this.consumeOAuthState(state, 'github');
    const rememberMe = storedState.rememberMe ?? true;
    const clientId = this.requireGitHubClientId();
    const clientSecret = this.requireGitHubClientSecret();
    const redirectUri = this.buildServerCallbackUrl('github');

    const tokenPayload = await this.postForm<GitHubOAuthTokenResponse>(
      'https://github.com/login/oauth/access_token',
      {
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      },
      'GitHub',
    );

    if (tokenPayload.error || !tokenPayload.access_token) {
      throw new UnauthorizedException(
        tokenPayload.error_description ?? 'Failed to exchange GitHub authorization code',
      );
    }

    const profile = await this.fetchGitHubProfile(tokenPayload.access_token);
    const user = await this.upsertGitHubUser(profile, tokenPayload.access_token);
    const tokens = await this.issueTokenPair(user, rememberMe);

    return {
      tokens,
      redirect: this.sanitizeRedirectPath(storedState.redirect),
      rememberMe,
    };
  }

  async createGoogleAuthorizeUrl(redirect?: string, rememberMe = true): Promise<string> {
    const clientId = (this.configService.get('GOOGLE_CLIENT_ID', { infer: true }) ?? '').trim();
    if (clientId.length === 0) {
      this.logger.warn('Google OAuth requested but GOOGLE_CLIENT_ID is not configured');
      return this.buildPortalErrorRedirect('oauth_not_configured', 'google', redirect);
    }

    const state = randomBytes(24).toString('hex');
    const safeRedirect = this.sanitizeRedirectPath(redirect);

    await this.redisService.setJson(
      `${AUTH_OAUTH_STATE_PREFIX}${state}`,
      {
        provider: 'google',
        redirect: safeRedirect,
        rememberMe,
        createdAt: Date.now(),
      } satisfies OAuthStatePayload,
      AUTH_OAUTH_STATE_TTL_SECONDS,
    );

    const redirectUri = this.buildServerCallbackUrl('google');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GOOGLE_OAUTH_SCOPE,
      state,
      access_type: 'offline',
      prompt: 'select_account',
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleOAuthProviderCallback(
    provider: 'github' | 'google',
    query: { code?: string; state?: string; error?: string },
  ): Promise<string> {
    if (query.error) {
      const recoveredRedirect = await this.tryConsumeStateRedirect(query.state, provider);
      const safeError = query.error === 'access_denied' ? 'access_denied' : 'oauth_provider_error';
      this.logger.warn(`OAuth ${provider} callback returned error: ${safeError}`);
      return this.buildPortalErrorRedirect(safeError, provider, recoveredRedirect);
    }

    const code = query.code?.trim();
    const state = query.state?.trim();
    if (!code || !state) {
      this.logger.warn(`OAuth ${provider} callback missing code or state`);
      return this.buildPortalErrorRedirect('invalid_callback_params', provider, '/');
    }

    try {
      const result =
        provider === 'github'
          ? await this.handleGitHubCallback(code, state)
          : await this.handleGoogleCallback(code, state);
      return this.buildPortalCallbackRedirect(
        result.tokens,
        result.redirect,
        result.rememberMe,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown OAuth callback error';
      this.logger.warn(`OAuth ${provider} callback failed: ${message}`);

      let errorCode = 'oauth_callback_failed';
      if (error instanceof UnauthorizedException && message.includes('OAuth state')) {
        errorCode = 'invalid_state';
      } else if (error instanceof InternalServerErrorException && message.includes('not configured')) {
        errorCode = 'oauth_not_configured';
      }
      return this.buildPortalErrorRedirect(errorCode, provider, '/');
    }
  }

  async handleGoogleCallback(
    code: string,
    state: string,
  ): Promise<{ tokens: AuthTokensResponse; redirect: string; rememberMe: boolean }> {
    const storedState = await this.consumeOAuthState(state, 'google');
    const rememberMe = storedState.rememberMe ?? true;
    const clientId = this.requireGoogleClientId();
    const clientSecret = this.requireGoogleClientSecret();
    const redirectUri = this.buildServerCallbackUrl('google');

    const tokenPayload = await this.postForm<GoogleOAuthTokenResponse>(
      'https://oauth2.googleapis.com/token',
      {
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      },
      'Google',
    );

    if (tokenPayload.error || !tokenPayload.access_token) {
      throw new UnauthorizedException(
        tokenPayload.error_description ?? 'Failed to exchange Google authorization code',
      );
    }

    const profile = await this.fetchGoogleProfile(tokenPayload.access_token);
    const user = await this.upsertGoogleUser(profile);
    const tokens = await this.issueTokenPair(user, rememberMe);

    return {
      tokens,
      redirect: this.sanitizeRedirectPath(storedState.redirect),
      rememberMe,
    };
  }

  async loginWithVerifiedEmail(
    verifiedEmail: string,
    options: { rememberMe?: boolean; displayName?: string } = {},
  ): Promise<AuthTokensResponse> {
    const rememberMe = options.rememberMe ?? true;
    const normalizedEmail = verifiedEmail.trim().toLowerCase();
    const existing = await this.prismaService.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return this.issueTokenPair(existing, rememberMe);
    }

    const baseUsername = options.displayName?.trim() || normalizedEmail.split('@')[0] || 'member';
    const username = await this.generateUniqueUsername(baseUsername);
    const created = await this.prismaService.user.create({
      data: {
        email: normalizedEmail,
        username,
        role: Role.MEMBER,
      },
    });

    return this.issueTokenPair(created, rememberMe);
  }

  async initiateDeviceFlow(): Promise<GitHubDeviceCodeResponse> {
    const clientId = this.requireGitHubClientId();

    const payload = await this.postForm<GitHubDeviceCodeResponse & { error?: string }>(
      'https://github.com/login/device/code',
      {
        client_id: clientId,
        scope: GITHUB_OAUTH_SCOPE,
      },
      'GitHub',
    );

    if (payload.error || !payload.device_code) {
      throw new BadRequestException(payload.error ?? 'Failed to initiate GitHub device flow');
    }

    return {
      device_code: payload.device_code,
      user_code: payload.user_code,
      verification_uri: payload.verification_uri,
      expires_in: payload.expires_in,
      interval: payload.interval,
    };
  }

  async pollDeviceFlow(deviceCode: string): Promise<AuthTokensResponse> {
    const clientId = this.requireGitHubClientId();

    const tokenPayload = await this.postForm<GitHubOAuthTokenResponse>(
      'https://github.com/login/oauth/access_token',
      {
        client_id: clientId,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      },
      'GitHub',
    );

    if (tokenPayload.error) {
      if (tokenPayload.error === 'authorization_pending' || tokenPayload.error === 'slow_down') {
        throw new BadRequestException(tokenPayload.error);
      }
      throw new UnauthorizedException(tokenPayload.error_description ?? tokenPayload.error);
    }

    if (!tokenPayload.access_token) {
      throw new UnauthorizedException('GitHub device flow did not return an access token');
    }

    const profile = await this.fetchGitHubProfile(tokenPayload.access_token);
    const user = await this.upsertGitHubUser(profile, tokenPayload.access_token);
    return this.issueTokenPair(user);
  }

  async login(dto: LoginDto): Promise<AuthTokensResponse> {
    const rememberMe = dto.rememberMe ?? true;
    if (dto.oauth_token) {
      const profile = await this.fetchGitHubProfile(dto.oauth_token);
      const user = await this.upsertGitHubUser(profile, dto.oauth_token);
      return this.issueTokenPair(user, rememberMe);
    }

    if (dto.email !== undefined || dto.password !== undefined) {
      return this.loginWithDevAdminBypass(dto.email, dto.password, rememberMe);
    }

    if (dto.dev_username) {
      const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
      if (nodeEnv === 'production') {
        throw new ForbiddenException('dev_username login is disabled in production');
      }

      const username = dto.dev_username.trim();
      const user = await this.prismaService.user.upsert({
        where: { githubId: `dev:${username}` },
        create: {
          githubId: `dev:${username}`,
          username,
          email: `${username.toLowerCase()}@dev.local`,
          role: Role.MEMBER,
        },
        update: {
          username,
        },
      });

      return this.issueTokenPair(user, rememberMe);
    }

    throw new BadRequestException(
      'Either oauth_token, email/password, or dev_username must be provided',
    );
  }

  private async loginWithDevAdminBypass(
    rawEmail?: string,
    rawPassword?: string,
    rememberMe = true,
  ): Promise<AuthTokensResponse> {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    if (nodeEnv !== 'development') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const configuredEmail = (this.configService.get('DEV_ADMIN_EMAIL', { infer: true }) ?? '')
      .trim()
      .toLowerCase();
    const configuredPassword =
      this.configService.get('DEV_ADMIN_PASSWORD', { infer: true }) ?? '';

    if (configuredEmail.length === 0 || configuredPassword.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const normalizedEmail = (rawEmail ?? '').trim().toLowerCase();
    const providedPassword = rawPassword ?? '';

    if (normalizedEmail.length === 0 || providedPassword.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const emailMatches = this.constantTimeStringEqual(normalizedEmail, configuredEmail);
    const passwordMatches = this.constantTimeStringEqual(providedPassword, configuredPassword);

    if (!emailMatches || !passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const adminUser = await this.resolveSingleDevAdminUser(configuredEmail);
    return this.issueTokenPair(adminUser, rememberMe);
  }

  private constantTimeStringEqual(left: string, right: string): boolean {
    const leftDigest = createHash('sha256').update(left, 'utf8').digest();
    const rightDigest = createHash('sha256').update(right, 'utf8').digest();
    return timingSafeEqual(leftDigest, rightDigest);
  }

  private async resolveSingleDevAdminUser(adminEmail: string): Promise<User> {
    const testAdminGithubId = (
      this.configService.get('TEST_ADMIN_GITHUB_ID', { infer: true }) ?? ''
    ).trim();

    if (testAdminGithubId.length > 0) {
      const configuredAdmin = await this.prismaService.user.findUnique({
        where: { githubId: testAdminGithubId },
      });
      if (configuredAdmin && configuredAdmin.role === Role.ADMIN) {
        return configuredAdmin;
      }
    }

    const existingAdmin = await this.prismaService.user.findFirst({
      where: { role: Role.ADMIN },
      orderBy: { createdAt: 'asc' },
    });

    if (existingAdmin) {
      return existingAdmin;
    }

    const githubId = testAdminGithubId || `dev-admin:${adminEmail}`;
    const username = adminEmail.split('@')[0]?.trim() || 'dev_admin';

    return this.prismaService.user.create({
      data: {
        githubId,
        username,
        email: adminEmail,
        role: Role.ADMIN,
      },
    });
  }

  async refresh(refreshToken: string): Promise<AuthTokensResponse> {
    const secret = this.configService.get('JWT_SECRET', { infer: true });
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.jti || !payload.sub || !payload.exp) {
      throw new UnauthorizedException('Malformed refresh token payload');
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const usedKey = `${AUTH_REFRESH_USED_PREFIX}${payload.jti}`;
    const usedByUserId = await this.getRedisKey(usedKey);
    if (usedByUserId) {
      const revokedBeforeKey = `${AUTH_USER_REVOKED_BEFORE_PREFIX}${payload.sub}`;
      await this.setRedisKey(revokedBeforeKey, String(nowSeconds), AUTH_REFRESH_MAX_TTL_SECONDS);
      this.logger.warn(`Security alert [REFRESH_TOKEN_REUSED]: userId=${payload.sub}`);
      throw new UnauthorizedException({
        message: 'Refresh token reuse detected; all active sessions have been revoked',
        error: 'REFRESH_TOKEN_REUSED',
      });
    }

    const revokedBeforeKey = `${AUTH_USER_REVOKED_BEFORE_PREFIX}${payload.sub}`;
    const revokedBeforeRaw = await this.getRedisKey(revokedBeforeKey);
    if (revokedBeforeRaw !== null && revokedBeforeRaw !== undefined) {
      const revokedBefore = Number(revokedBeforeRaw);
      if (
        Number.isFinite(revokedBefore) &&
        (payload.iat === undefined || payload.iat <= revokedBefore)
      ) {
        throw new UnauthorizedException('Session has been revoked due to security policy');
      }
    }

    const blacklistKey = `${AUTH_BLACKLIST_PREFIX}${payload.jti}`;
    const isBlacklisted = await this.getRedisKey(blacklistKey);
    if (isBlacklisted) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const user = await this.prismaService.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    const remainingTtl = Math.max(1, payload.exp - nowSeconds);
    await this.setRedisKey(usedKey, payload.sub, remainingTtl);

    return this.issueTokenPair(user, payload.rememberMe ?? true);
  }

  private async getRedisKey(key: string): Promise<string | null> {
    if (typeof this.redisService.getValue === 'function') {
      return this.redisService.getValue(key);
    }
    return this.redisService.getClient().get(key);
  }

  private async setRedisKey(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (typeof this.redisService.setValue === 'function') {
      await this.redisService.setValue(key, value, ttlSeconds);
      return;
    }
    await this.redisService.getClient().set(key, value, 'EX', Math.max(1, Math.floor(ttlSeconds)));
  }

  async logout(user: AuthenticatedUser, refreshToken?: string): Promise<{ loggedOut: boolean }> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const accessTtl = Math.max(1, user.exp - nowSeconds);
    const accessBlacklistKey = `${AUTH_BLACKLIST_PREFIX}${user.jti}`;
    if (typeof this.redisService.setValue === 'function') {
      await this.redisService.setValue(accessBlacklistKey, '1', accessTtl);
    } else {
      await this.redisService.getClient().set(accessBlacklistKey, '1', 'EX', accessTtl);
    }

    if (refreshToken) {
      const secret = this.configService.get('JWT_SECRET', { infer: true });
      try {
        const refreshPayload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
          secret,
        });
        if (refreshPayload.type === 'refresh' && refreshPayload.jti && refreshPayload.exp) {
          const refreshTtl = Math.max(1, refreshPayload.exp - nowSeconds);
          const refreshBlacklistKey = `${AUTH_BLACKLIST_PREFIX}${refreshPayload.jti}`;
          if (typeof this.redisService.setValue === 'function') {
            await this.redisService.setValue(refreshBlacklistKey, '1', refreshTtl);
          } else {
            await this.redisService.getClient().set(refreshBlacklistKey, '1', 'EX', refreshTtl);
          }
        }
      } catch {
        // Ignore invalid/expired refresh tokens during logout.
      }
    }

    return { loggedOut: true };
  }

  async getMe(userId: string): Promise<SanitizedUser> {
    const user = await this.prismaService.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.sanitizeUser(user);
  }

  sanitizeUser(user: User): SanitizedUser {
    return {
      id: user.id,
      githubId: user.githubId,
      googleId: user.googleId,
      username: user.username,
      email: user.email,
      avatarUrl: user.avatarUrl,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  private async issueTokenPair(
    user: User,
    rememberMe = true,
  ): Promise<AuthTokensResponse> {
    const secret = this.configService.get('JWT_SECRET', { infer: true });
    const expiresIn = this.configService.get('JWT_EXPIRES_IN', { infer: true });

    const accessPayload: JwtPayload = {
      sub: user.id,
      githubId: user.githubId,
      username: user.username,
      role: user.role,
      jti: randomUUID(),
      type: 'access',
    };

    const refreshPayload: JwtPayload = {
      sub: user.id,
      githubId: user.githubId,
      username: user.username,
      role: user.role,
      jti: randomUUID(),
      type: 'refresh',
      rememberMe,
    };

    const accessOptions: JwtSignOptions = {
      secret,
      expiresIn: expiresIn as JwtSignOptions['expiresIn'],
    };

    const refreshOptions: JwtSignOptions = {
      secret,
      expiresIn: rememberMe ? '30d' : '24h',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, accessOptions),
      this.jwtService.signAsync(refreshPayload, refreshOptions),
    ]);

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn,
      user: this.sanitizeUser(user),
    };
  }

  private async upsertGitHubUser(
    profile: GitHubUserProfile,
    githubAccessToken: string,
  ): Promise<User> {
    const encryptedToken = this.tokenCryptoService.encrypt(githubAccessToken);
    const githubId = String(profile.id);
    const normalizedEmail = profile.email ? profile.email.trim().toLowerCase() : null;

    const byGithubId = await this.prismaService.user.findUnique({
      where: { githubId },
    });
    if (byGithubId) {
      return this.prismaService.user.update({
        where: { id: byGithubId.id },
        data: {
          username: profile.login,
          email: byGithubId.email ?? normalizedEmail,
          avatarUrl: profile.avatar_url ?? byGithubId.avatarUrl,
          githubAccessTokenEncrypted: encryptedToken,
        },
      });
    }

    if (normalizedEmail) {
      const byEmail = await this.prismaService.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (byEmail) {
        return this.prismaService.user.update({
          where: { id: byEmail.id },
          data: {
            githubId,
            avatarUrl: byEmail.avatarUrl ?? profile.avatar_url,
            githubAccessTokenEncrypted: encryptedToken,
          },
        });
      }
    }

    return this.prismaService.user.create({
      data: {
        githubId,
        username: profile.login,
        email: normalizedEmail,
        avatarUrl: profile.avatar_url,
        role: Role.MEMBER,
        githubAccessTokenEncrypted: encryptedToken,
      },
    });
  }

  private async upsertGoogleUser(profile: GoogleUserInfo): Promise<User> {
    const googleId = profile.sub;
    const normalizedEmail =
      profile.email && profile.email_verified !== false
        ? profile.email.trim().toLowerCase()
        : null;

    const byGoogleId = await this.prismaService.user.findUnique({
      where: { googleId },
    });
    if (byGoogleId) {
      return this.prismaService.user.update({
        where: { id: byGoogleId.id },
        data: {
          email: byGoogleId.email ?? normalizedEmail,
          avatarUrl: byGoogleId.avatarUrl ?? profile.picture ?? null,
        },
      });
    }

    if (normalizedEmail) {
      const byEmail = await this.prismaService.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (byEmail) {
        return this.prismaService.user.update({
          where: { id: byEmail.id },
          data: {
            googleId,
            avatarUrl: byEmail.avatarUrl ?? profile.picture ?? null,
          },
        });
      }
    }

    const baseName =
      profile.name?.trim() ||
      (normalizedEmail ? normalizedEmail.split('@')[0] : undefined) ||
      `google_${googleId.slice(0, 8)}`;
    const username = await this.generateUniqueUsername(baseName);

    return this.prismaService.user.create({
      data: {
        googleId,
        username,
        email: normalizedEmail,
        avatarUrl: profile.picture ?? null,
        role: Role.MEMBER,
      },
    });
  }

  private async generateUniqueUsername(rawBase: string): Promise<string> {
    const sanitized = rawBase
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24);
    const base = sanitized.length >= 2 ? sanitized : 'member';

    const existing = await this.prismaService.user.findFirst({
      where: { username: base },
      select: { id: true },
    });
    if (!existing) {
      return base;
    }

    const suffix = randomBytes(2).toString('hex');
    return `${base.slice(0, 19)}_${suffix}`;
  }

  private async tryConsumeStateRedirect(
    state: string | undefined,
    expectedProvider: 'github' | 'google',
  ): Promise<string> {
    if (!state || state.trim().length === 0) {
      return '/';
    }
    const stateKey = `${AUTH_OAUTH_STATE_PREFIX}${state.trim()}`;
    const storedState = await this.redisService.getJson<OAuthStatePayload>(stateKey);
    if (!storedState || (storedState.provider && storedState.provider !== expectedProvider)) {
      return '/';
    }
    await this.redisService.del(stateKey);
    return this.sanitizeRedirectPath(storedState.redirect);
  }

  private async consumeOAuthState(
    state: string,
    expectedProvider: 'github' | 'google',
  ): Promise<OAuthStatePayload> {
    const stateKey = `${AUTH_OAUTH_STATE_PREFIX}${state}`;
    const storedState = await this.redisService.getJson<OAuthStatePayload>(stateKey);
    if (!storedState || (storedState.provider && storedState.provider !== expectedProvider)) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    await this.redisService.del(stateKey);
    return storedState;
  }

  private buildServerCallbackUrl(provider: 'github' | 'google'): string {
    const envKey = provider === 'github' ? 'GITHUB_CALLBACK_URL' : 'GOOGLE_CALLBACK_URL';
    const configuredCallback = (this.configService.get(envKey, { infer: true }) ?? '').trim();
    if (configuredCallback.length > 0) {
      return configuredCallback;
    }
    const appUrl = this.configService.get('APP_URL', { infer: true }).replace(/\/+$/, '');
    const apiPrefix = this.configService
      .get('API_PREFIX', { infer: true })
      .replace(/^\/+|\/+$/g, '');
    return `${appUrl}/${apiPrefix}/v1/auth/${provider}/callback`;
  }

  private async fetchGitHubProfile(githubToken: string): Promise<GitHubUserProfile> {
    const headers = {
      Authorization: `Bearer ${githubToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'AllAboutIT-Server',
    };

    const userResponse = await fetch('https://api.github.com/user', { headers });
    if (!userResponse.ok) {
      throw new UnauthorizedException('Invalid GitHub access token');
    }

    const profile = (await userResponse.json()) as GitHubUserProfile;
    if (!profile.email) {
      const emailsResponse = await fetch('https://api.github.com/user/emails', { headers });
      if (emailsResponse.ok) {
        const emails = (await emailsResponse.json()) as GitHubEmailEntry[];
        const primaryVerified = emails.find((entry) => entry.primary && entry.verified);
        const firstVerified = emails.find((entry) => entry.verified);
        profile.email = primaryVerified?.email ?? firstVerified?.email ?? null;
      }
    }

    return profile;
  }

  private async fetchGoogleProfile(googleAccessToken: string): Promise<GoogleUserInfo> {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: {
        Authorization: `Bearer ${googleAccessToken}`,
      },
    });

    if (!response.ok) {
      throw new UnauthorizedException('Invalid Google access token');
    }

    const profile = (await response.json()) as GoogleUserInfo;
    if (!profile.sub) {
      throw new UnauthorizedException('Google userinfo missing subject identifier');
    }

    return profile;
  }

  private async postForm<T>(
    url: string,
    body: Record<string, string>,
    providerLabel: string,
  ): Promise<T> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'AllAboutIT-Server',
      },
      body: new URLSearchParams(body).toString(),
    });

    if (!response.ok) {
      throw new BadRequestException(`${providerLabel} OAuth request failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  }

  async getDecryptedGithubAccessToken(
    userId: string,
  ): Promise<{ username: string; accessToken: string | null }> {
    const user = await this.prismaService.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.githubAccessTokenEncrypted) {
      return { username: user?.username ?? '', accessToken: null };
    }

    try {
      const decrypted = this.tokenCryptoService.decrypt(user.githubAccessTokenEncrypted).trim();
      return {
        username: user.username,
        accessToken: decrypted.length > 0 ? decrypted : null,
      };
    } catch {
      return { username: user.username, accessToken: null };
    }
  }

  private requireGitHubClientId(): string {
    const clientId = this.configService.get('GITHUB_CLIENT_ID', { infer: true });
    if (!clientId || clientId.trim().length === 0) {
      throw new InternalServerErrorException('GITHUB_CLIENT_ID is not configured');
    }
    return clientId.trim();
  }

  private requireGitHubClientSecret(): string {
    const clientSecret = this.configService.get('GITHUB_CLIENT_SECRET', { infer: true });
    if (!clientSecret || clientSecret.trim().length === 0) {
      throw new InternalServerErrorException('GITHUB_CLIENT_SECRET is not configured');
    }
    return clientSecret.trim();
  }

  private requireGoogleClientId(): string {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true });
    if (!clientId || clientId.trim().length === 0) {
      throw new InternalServerErrorException('GOOGLE_CLIENT_ID is not configured');
    }
    return clientId.trim();
  }

  private requireGoogleClientSecret(): string {
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true });
    if (!clientSecret || clientSecret.trim().length === 0) {
      throw new InternalServerErrorException('GOOGLE_CLIENT_SECRET is not configured');
    }
    return clientSecret.trim();
  }
}
