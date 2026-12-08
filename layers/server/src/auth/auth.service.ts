import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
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
  GITHUB_OAUTH_SCOPE,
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

@Injectable()
export class AuthService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly tokenCryptoService: TokenCryptoService,
  ) {}

  async createGitHubAuthorizeUrl(): Promise<string> {
    const clientId = this.requireGitHubClientId();
    const state = randomBytes(24).toString('hex');

    await this.redisService.setJson(
      `${AUTH_OAUTH_STATE_PREFIX}${state}`,
      { createdAt: Date.now() },
      AUTH_OAUTH_STATE_TTL_SECONDS,
    );

    const appUrl = this.configService.get('APP_URL', { infer: true }).replace(/\/+$/, '');
    const apiPrefix = this.configService.get('API_PREFIX', { infer: true }).replace(/^\/+|\/+$/g, '');
    const redirectUri = `${appUrl}/${apiPrefix}/v1/auth/github/callback`;

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: GITHUB_OAUTH_SCOPE,
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleGitHubCallback(code: string, state: string): Promise<AuthTokensResponse> {
    const stateKey = `${AUTH_OAUTH_STATE_PREFIX}${state}`;
    const storedState = await this.redisService.getJson<{ createdAt: number }>(stateKey);
    if (!storedState) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }

    await this.redisService.del(stateKey);

    const clientId = this.requireGitHubClientId();
    const clientSecret = this.requireGitHubClientSecret();

    const tokenPayload = await this.postGitHubForm<GitHubOAuthTokenResponse>(
      'https://github.com/login/oauth/access_token',
      {
        client_id: clientId,
        client_secret: clientSecret,
        code,
      },
    );

    if (tokenPayload.error || !tokenPayload.access_token) {
      throw new UnauthorizedException(
        tokenPayload.error_description ?? 'Failed to exchange GitHub authorization code',
      );
    }

    const profile = await this.fetchGitHubProfile(tokenPayload.access_token);
    const user = await this.upsertGitHubUser(profile, tokenPayload.access_token);
    return this.issueTokenPair(user);
  }

  async initiateDeviceFlow(): Promise<GitHubDeviceCodeResponse> {
    const clientId = this.requireGitHubClientId();

    const payload = await this.postGitHubForm<GitHubDeviceCodeResponse & { error?: string }>(
      'https://github.com/login/device/code',
      {
        client_id: clientId,
        scope: GITHUB_OAUTH_SCOPE,
      },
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

    const tokenPayload = await this.postGitHubForm<GitHubOAuthTokenResponse>(
      'https://github.com/login/oauth/access_token',
      {
        client_id: clientId,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      },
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
    if (dto.oauth_token) {
      const profile = await this.fetchGitHubProfile(dto.oauth_token);
      const user = await this.upsertGitHubUser(profile, dto.oauth_token);
      return this.issueTokenPair(user);
    }

    if (dto.email !== undefined || dto.password !== undefined) {
      return this.loginWithDevAdminBypass(dto.email, dto.password);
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
          email: `${username}@dev.local`,
          role: Role.MEMBER,
        },
        update: {
          username,
        },
      });

      return this.issueTokenPair(user);
    }

    throw new BadRequestException(
      'Either oauth_token, email/password, or dev_username must be provided',
    );
  }

  private async loginWithDevAdminBypass(
    rawEmail?: string,
    rawPassword?: string,
  ): Promise<AuthTokensResponse> {
    // Triple-Lock Local Guard:
    // 1. Strictly NODE_ENV === 'development'
    // 2. Both DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD configured non-empty
    // 3. Constant-time SHA-256 digest comparison for email and password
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
    return this.issueTokenPair(adminUser);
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

    const blacklistKey = `${AUTH_BLACKLIST_PREFIX}${payload.jti}`;
    const isBlacklisted = await this.redisService.getClient().get(blacklistKey);
    if (isBlacklisted) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const remainingTtl = Math.max(1, payload.exp - Math.floor(Date.now() / 1000));
    await this.redisService.getClient().set(blacklistKey, '1', 'EX', remainingTtl);

    const user = await this.prismaService.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return this.issueTokenPair(user);
  }

  async logout(user: AuthenticatedUser, refreshToken?: string): Promise<{ loggedOut: boolean }> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const accessTtl = Math.max(1, user.exp - nowSeconds);
    await this.redisService
      .getClient()
      .set(`${AUTH_BLACKLIST_PREFIX}${user.jti}`, '1', 'EX', accessTtl);

    if (refreshToken) {
      const secret = this.configService.get('JWT_SECRET', { infer: true });
      try {
        const refreshPayload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
          secret,
        });
        if (refreshPayload.type === 'refresh' && refreshPayload.jti && refreshPayload.exp) {
          const refreshTtl = Math.max(1, refreshPayload.exp - nowSeconds);
          await this.redisService
            .getClient()
            .set(`${AUTH_BLACKLIST_PREFIX}${refreshPayload.jti}`, '1', 'EX', refreshTtl);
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
      username: user.username,
      email: user.email,
      avatarUrl: user.avatarUrl,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  private async issueTokenPair(user: User): Promise<AuthTokensResponse> {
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
    };

    const accessOptions: JwtSignOptions = {
      secret,
      expiresIn: expiresIn as JwtSignOptions['expiresIn'],
    };

    const refreshOptions: JwtSignOptions = {
      secret,
      expiresIn: '30d',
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

    return this.prismaService.user.upsert({
      where: { githubId: String(profile.id) },
      create: {
        githubId: String(profile.id),
        username: profile.login,
        email: profile.email,
        avatarUrl: profile.avatar_url,
        role: Role.MEMBER,
        githubAccessTokenEncrypted: encryptedToken,
      },
      update: {
        username: profile.login,
        email: profile.email,
        avatarUrl: profile.avatar_url,
        githubAccessTokenEncrypted: encryptedToken,
      },
    });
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

  private async postGitHubForm<T>(url: string, body: Record<string, string>): Promise<T> {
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
      throw new BadRequestException(`GitHub OAuth request failed with status ${response.status}`);
    }

    return (await response.json()) as T;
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
}
