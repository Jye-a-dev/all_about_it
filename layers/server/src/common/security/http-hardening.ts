import { HttpStatus, type INestApplication } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import type { NextFunction, Request, Response } from 'express';
import { json, urlencoded } from 'express';
import helmet, { type HelmetOptions } from 'helmet';
import { HttpExceptionFilter, mapBodyParserError } from '../filters/http-exception.filter.js';
import { TransformInterceptor } from '../interceptors/transform.interceptor.js';
import {
  REQUEST_ID_HEADER_CANONICAL,
  resolveRequestId,
} from '../observability/observability.config.js';
import { setupSwagger } from '../swagger/swagger.config.js';
import { SecureValidationPipe } from './secure-validation.pipe.js';

export const BODY_SIZE_LIMIT = '1mb';
export const CORS_ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const;
export const CORS_ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-Request-Id',
  'X-Requested-With',
  'X-CSRF-Token',
] as const;
export const CORS_EXPOSED_HEADERS = ['X-Request-Id', 'Retry-After'] as const;

export interface HttpHardeningOptions {
  nodeEnv: string;
  apiPrefix: string;
  corsAllowedOrigins: string;
  clientPortalUrl?: string;
  enableSwagger: boolean;
  swaggerPath: string;
}

/** Normalizes a single origin (`scheme://host[:port]`), or returns null when invalid/wildcard. */
export function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed || trimmed.includes('*')) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function parseCorsOrigins(...sources: Array<string | undefined>): string[] {
  const origins = new Set<string>();
  for (const source of sources) {
    for (const entry of (source ?? '').split(',')) {
      const origin = normalizeOrigin(entry);
      if (origin) {
        origins.add(origin);
      }
    }
  }
  return Array.from(origins);
}

export function buildCorsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const whitelist = new Set(allowedOrigins);
  return {
    // Unknown origins get no Access-Control-Allow-Origin header (browser blocks) — no 500, no stack.
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) {
        callback(null, true); // same-origin, curl, server-to-server
        return;
      }
      callback(null, whitelist.has(normalizeOrigin(origin) ?? ''));
    },
    credentials: true,
    methods: [...CORS_ALLOWED_METHODS],
    allowedHeaders: [...CORS_ALLOWED_HEADERS],
    exposedHeaders: [...CORS_EXPOSED_HEADERS],
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
}

export function buildHelmetOptions(nodeEnv: string): HelmetOptions {
  const isProduction = nodeEnv === 'production';

  // Production serves JSON only; non-production additionally allows Swagger UI assets.
  const directives: Record<string, string[]> = isProduction
    ? {
        'default-src': ["'none'"],
        'base-uri': ["'none'"],
        'form-action': ["'none'"],
        'frame-ancestors': ["'none'"],
      }
    : {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        'object-src': ["'none'"],
        'script-src': ["'self'", "'unsafe-inline'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https:'],
        'img-src': ["'self'", 'data:', 'https:'],
        'font-src': ["'self'", 'data:', 'https:'],
        'connect-src': ["'self'"],
      };

  return {
    contentSecurityPolicy: { useDefaults: false, directives },
    frameguard: { action: 'deny' },
    noSniff: true,
    hidePoweredBy: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: isProduction
      ? { maxAge: 31_536_000, includeSubDomains: true }
      : false,
    crossOriginEmbedderPolicy: false,
  };
}

export function shouldMountSwagger(nodeEnv: string, enableSwagger: boolean): boolean {
  return nodeEnv !== 'production' && enableSwagger;
}

/**
 * Applies the full HTTP security pipeline. Must run before `app.init()` / `app.listen()`.
 * The app must be created with `bodyParser: false` so the 1MB limit below is authoritative.
 */
export function configureHttpHardening(app: INestApplication, options: HttpHardeningOptions): void {
  const expressApp = app.getHttpAdapter().getInstance() as { disable?: (setting: string) => void };
  expressApp.disable?.('x-powered-by');

  app.use(helmet(buildHelmetOptions(options.nodeEnv)));
  app.use(json({ limit: BODY_SIZE_LIMIT }));
  app.use(urlencoded({ extended: true, limit: BODY_SIZE_LIMIT }));
  // Hand body-parser failures (413 / malformed JSON) to the global filter as HttpExceptions.
  app.use((error: unknown, _req: Request, _res: Response, next: NextFunction) => {
    next(mapBodyParserError(error));
  });

  app.enableCors(
    buildCorsOptions(parseCorsOrigins(options.corsAllowedOrigins, options.clientPortalUrl)),
  );

  app.setGlobalPrefix(options.apiPrefix);
  app.useGlobalPipes(new SecureValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  if (shouldMountSwagger(options.nodeEnv, options.enableSwagger)) {
    setupSwagger(app, options.swaggerPath, options.nodeEnv);
  } else {
    const swaggerPrefix = `/${options.swaggerPath.replace(/^\/+/, '')}`;
    const blockedSwaggerPaths = [swaggerPrefix, `${swaggerPrefix}-json`, `${swaggerPrefix}-yaml`];
    app.use(blockedSwaggerPaths, (req: Request, res: Response) => {
      const requestId = resolveRequestId(req.headers);
      res.setHeader(REQUEST_ID_HEADER_CANONICAL, requestId);
      res.status(HttpStatus.NOT_FOUND).json({
        success: false,
        statusCode: HttpStatus.NOT_FOUND,
        error: 'NOT_FOUND',
        message: 'Not Found',
        requestId,
        path: req.originalUrl || req.path,
        timestamp: new Date().toISOString(),
      });
    });
  }
}
