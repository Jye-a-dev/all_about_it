import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { EnvConfig } from '../../config/env.validation.js';
import { RedisService } from '../../redis/redis.service.js';
import { AUTH_BLACKLIST_PREFIX } from '../auth.constants.js';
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
    const token = this.extractBearerToken(request);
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

    const isBlacklisted = await this.redisService
      .getClient()
      .get(`${AUTH_BLACKLIST_PREFIX}${payload.jti}`);

    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked');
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

  private extractBearerToken(request: HttpRequestLike): string | null {
    const rawHeader = request.headers?.authorization;
    const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!header || typeof header !== 'string') {
      return null;
    }

    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    return token.trim();
  }
}
