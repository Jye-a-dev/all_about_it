import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import {
  AUTH_BLACKLIST_PREFIX,
  AUTH_USER_REVOKED_BEFORE_PREFIX,
} from '../auth.constants.js';
import type { AuthenticatedUser, JwtPayload } from '../auth.types.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';

interface HttpRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly redisService: RedisService,
    private readonly prismaService: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<HttpRequestLike>();
    const rawHeader = this.getAuthorizationHeader(request);

    if (!rawHeader) {
      throw new UnauthorizedException('Missing or invalid authorization header');
    }

    const [scheme, credentials] = rawHeader.split(/\s+/, 2);
    if (scheme?.toLowerCase() === 'basic') {
      return this.authenticateDevBasic(request, credentials);
    }

    const token = this.extractBearerToken(rawHeader);
    if (!token) {
      throw new UnauthorizedException('Missing or invalid authorization header');
    }

    const secret = this.configService.get('JWT_SECRET', { infer: true });
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (payload.type !== 'access' || !payload.sub || !payload.jti || !payload.exp) {
      throw new UnauthorizedException('Malformed access token payload');
    }

    const blacklistKey = `${AUTH_BLACKLIST_PREFIX}${payload.jti}`;
    const isBlacklisted =
      typeof this.redisService.getValue === 'function'
        ? await this.redisService.getValue(blacklistKey)
        : await this.redisService.getClient().get(blacklistKey);

    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked');
    }

    const revokedBeforeKey = `${AUTH_USER_REVOKED_BEFORE_PREFIX}${payload.sub}`;
    const revokedBeforeRaw =
      typeof this.redisService.getValue === 'function'
        ? await this.redisService.getValue(revokedBeforeKey)
        : await this.redisService.getClient().get(revokedBeforeKey);

    if (revokedBeforeRaw !== null && revokedBeforeRaw !== undefined) {
      const revokedBefore = Number(revokedBeforeRaw);
      if (
        Number.isFinite(revokedBefore) &&
        (payload.iat === undefined || payload.iat <= revokedBefore)
      ) {
        throw new UnauthorizedException('Session has been revoked due to security policy');
      }
    }

    request.user = {
      id: payload.sub,
      githubId: payload.githubId,
      username: payload.username,
      role: payload.role,
      jti: payload.jti,
      exp: payload.exp,
    };

    return true;
  }

  private async authenticateDevBasic(
    request: HttpRequestLike,
    encodedCredentials: string | undefined,
  ): Promise<boolean> {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    if (nodeEnv === 'production') {
      throw new UnauthorizedException('Basic authentication is disabled in production');
    }

    if (!encodedCredentials) {
      throw new UnauthorizedException('Missing Basic authentication credentials');
    }

    const decoded = Buffer.from(encodedCredentials, 'base64').toString('utf8');
    const colonIndex = decoded.indexOf(':');
    if (colonIndex === -1) {
      throw new UnauthorizedException('Malformed Basic authentication credentials');
    }

    const username = decoded.slice(0, colonIndex).trim();
    const password = decoded.slice(colonIndex + 1);

    if (username.length === 0) {
      throw new UnauthorizedException('Username is required for Basic authentication');
    }

    const configuredPassword = this.configService.get('DEV_BASIC_PASSWORD', { infer: true });
    if (configuredPassword && configuredPassword.length > 0) {
      const providedBuf = Buffer.from(password, 'utf8');
      const expectedBuf = Buffer.from(configuredPassword, 'utf8');
      if (
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
      ) {
        throw new UnauthorizedException('Invalid dev basic password');
      }
    } else if (password.length === 0) {
      throw new UnauthorizedException('Password is required for Basic authentication');
    }

    const githubId = `dev:${username}`;
    const user = await this.prismaService.user.upsert({
      where: { githubId },
      create: {
        githubId,
        username,
        email: `${username}@dev.local`,
        role: Role.MEMBER,
      },
      update: {
        username,
      },
    });

    request.user = {
      id: user.id,
      githubId: user.githubId,
      username: user.username,
      role: user.role,
      jti: 'dev-basic',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    return true;
  }

  private getAuthorizationHeader(request: HttpRequestLike): string | null {
    const rawHeader = request.headers?.authorization;
    const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!header || typeof header !== 'string') {
      return null;
    }

    const trimmed = header.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private extractBearerToken(header: string | null): string | null {
    if (!header) {
      return null;
    }

    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    return token.trim();
  }
}
