import { PassThrough } from 'node:stream';
import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { pinoHttp } from 'pino-http';
import { describe, expect, it, vi } from 'vitest';
import { AdminController } from '../admin/admin.controller.js';
import { CmsController, SyncTriggerController } from '../cms/cms.controller.js';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter.js';
import {
  buildPinoHttpOptions,
  REQUEST_ID_HEADER_CANONICAL,
} from '../common/observability/observability.config.js';
import { AppThrottlerGuard } from '../common/throttler/app-throttler.guard.js';
import { RedisThrottlerStorage } from '../common/throttler/redis-throttler.storage.js';
import type { EnvConfig } from '../config/env.validation.js';
import { HealthController } from '../modules/health/health.controller.js';
import { PresetsController } from '../presets/presets.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';

describe('T-013 Observability (Logging, Healthcheck & Rate Limiting)', () => {
  describe('Structured NDJSON Logging, X-Request-Id & Redaction', () => {
    it('propagates X-Request-Id, emits 1-line NDJSON, and redacts sensitive fields', async () => {
      const lines: string[] = [];
      const stream = new PassThrough();
      stream.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          lines.push(...text.split('\n'));
        }
      });

      const options = buildPinoHttpOptions('info');
      const httpLogger = pinoHttp({
        ...options,
        stream,
      });

      const headersSet = new Map<string, string>();
      const req = {
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: {
          'x-request-id': 'trace-req-123',
          authorization: 'Bearer super-secret-jwt-token',
          cookie: 'session=secret-cookie-value',
        },
        body: {
          password: 'my-secret-password',
          accessToken: 'gho_secret_access_token',
          refreshToken: 'rt_secret_refresh_token',
        },
        user: { id: 'user-uuid-1' },
        remoteAddress: '127.0.0.1',
      } as unknown as Parameters<typeof httpLogger>[0];

      const res = {
        statusCode: 200,
        headersSent: false,
        setHeader: (name: string, value: string) => {
          headersSet.set(name, value);
        },
        getHeader: (name: string) => headersSet.get(name),
        on: vi.fn(),
        once: vi.fn(),
        emit: vi.fn(),
        removeListener: vi.fn(),
      } as unknown as Parameters<typeof httpLogger>[1];

      httpLogger(req, res, () => {});
      expect(headersSet.get(REQUEST_ID_HEADER_CANONICAL)).toBe('trace-req-123');

      const encryptedField = ['githubAccessToken', 'Encrypted'].join('');
      (req as unknown as { log: { info: (obj: Record<string, unknown>, msg: string) => void } }).log.info(
        {
          token: 'raw-token',
          GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'base64-secret-json',
          [encryptedField]: 'aes-gcm-ciphertext',
        },
        'Audit test log',
      );

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(lines.length).toBeGreaterThan(0);

      const combined = lines.join('\n');
      expect(combined).not.toContain('super-secret-jwt-token');
      expect(combined).not.toContain('secret-cookie-value');
      expect(combined).not.toContain('my-secret-password');
      expect(combined).not.toContain('gho_secret_access_token');
      expect(combined).not.toContain('rt_secret_refresh_token');
      expect(combined).not.toContain('raw-token');
      expect(combined).not.toContain('base64-secret-json');
      expect(combined).not.toContain('aes-gcm-ciphertext');

      const parsed = JSON.parse(lines[lines.length - 1] ?? '{}') as Record<string, unknown>;
      expect(parsed.layer).toBe('server');
      expect(parsed.service).toBe('allaboutit-server');
      expect(parsed.requestId).toBe('trace-req-123');
      expect(parsed.userId).toBe('user-uuid-1');
      expect(parsed.level).toBe('info');
      expect(typeof parsed.timestamp).toBe('string');
      expect(parsed.token).toBe('[REDACTED]');
    });

    it('generates UUID v4 X-Request-Id when header is missing', () => {
      const options = buildPinoHttpOptions('info');
      const headersSet = new Map<string, string>();
      const req = { headers: {} } as unknown as Parameters<typeof options.genReqId>[0];
      const res = {
        headersSent: false,
        setHeader: (name: string, value: string) => headersSet.set(name, value),
      } as unknown as Parameters<typeof options.genReqId>[1];

      const generated = options.genReqId(req, res);
      expect(generated).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(headersSet.get(REQUEST_ID_HEADER_CANONICAL)).toBe(generated);
    });
  });

  describe('HealthController (/api/health)', () => {
    const configService = {
      get: vi.fn(() => 'test'),
    } as unknown as ConfigService<EnvConfig, true>;

    it('is marked @Public() and @SkipThrottle() so probes are never rate-limited', () => {
      const reflector = new Reflector();
      const checkHandler = Object.getOwnPropertyDescriptor(
        HealthController.prototype,
        'check',
      )?.value as (...args: unknown[]) => unknown;
      const isPublic = reflector.getAllAndOverride<boolean>('isPublic', [
        checkHandler,
        HealthController,
      ]);
      const skipThrottle = reflector.getAllAndOverride<boolean>('THROTTLER:SKIPdefault', [
        checkHandler,
        HealthController,
      ]);
      expect(isPublic).toBe(true);
      expect(skipThrottle).toBe(true);
    });

    it('returns HTTP 200 when both PostgreSQL and Redis are up', async () => {
      const prismaService = {
        ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 2.1 }),
      } as unknown as PrismaService;
      const redisService = {
        ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 0.8 }),
      } as unknown as RedisService;

      const statusFn = vi.fn();
      const res = { status: statusFn } as unknown as Response;

      const controller = new HealthController(configService, prismaService, redisService);
      const result = await controller.check(res);

      expect(statusFn).toHaveBeenCalledWith(200);
      expect(result.status).toBe('ok');
      expect(result.layer).toBe('server');
      expect(result.service).toBe('allaboutit-server');
      expect(result.checks.database).toEqual({ status: 'up', latencyMs: 2.1 });
      expect(result.checks.redis).toEqual({ status: 'up', latencyMs: 0.8 });
    });

    it('returns HTTP 503 degraded when Redis or DB is down', async () => {
      const prismaService = {
        ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 1.5 }),
      } as unknown as PrismaService;
      const redisService = {
        ping: vi.fn().mockResolvedValue({ ok: false, latencyMs: 3.2 }),
      } as unknown as RedisService;

      const statusFn = vi.fn();
      const res = { status: statusFn } as unknown as Response;

      const controller = new HealthController(configService, prismaService, redisService);
      const result = await controller.check(res);

      expect(statusFn).toHaveBeenCalledWith(503);
      expect(result.status).toBe('degraded');
      expect(result.checks.redis.status).toBe('down');
    });
  });

  describe('Redis Distributed Rate Limiting & Multi-Tier Throttler', () => {
    it('uses Redis Lua counter and blocks with 429 + Retry-After when limit is exceeded', async () => {
      const redisStore = new Map<string, number>();
      const mockRedisClient = {
        status: 'ready',
        eval: vi.fn((_script: string, _numKeys: number, key: string, ttlMs: number) => {
          const next = (redisStore.get(key) ?? 0) + 1;
          redisStore.set(key, next);
          return Promise.resolve([next, ttlMs]);
        }),
      };
      const redisService = {
        getClient: () => mockRedisClient,
      } as unknown as RedisService;
      const configService = {
        get: vi.fn(() => 'production'),
      } as unknown as ConfigService<EnvConfig, true>;

      const storage = new RedisThrottlerStorage(redisService, configService);
      const reflector = new Reflector();
      const guard = new AppThrottlerGuard(
        { throttlers: [{ name: 'default', ttl: 60000, limit: 2 }] },
        storage,
        reflector,
      );
      await guard.onModuleInit();

      const responseHeaders = new Map<string, string | number>();
      const mockReq = {
        ip: '203.0.113.10',
        headers: {},
        method: 'GET',
        url: '/api/v1/stacks',
      };
      const mockRes = {
        setHeader: (name: string, value: string | number) => responseHeaders.set(name, value),
      };

      const handler = function testHandler() {};
      class TestController {}
      const context = {
        getHandler: () => handler,
        getClass: () => TestController,
        switchToHttp: () => ({
          getRequest: () => mockReq,
          getResponse: () => mockRes,
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).resolves.toBe(true);
      await expect(guard.canActivate(context)).resolves.toBe(true);
      await expect(guard.canActivate(context)).rejects.toThrow(ThrottlerException);

      expect(responseHeaders.get('X-RateLimit-Limit')).toBe(2);
      expect(responseHeaders.get('X-RateLimit-Remaining')).toBe(0);
      expect(responseHeaders.get('Retry-After')).toBe(60);
      expect(mockRedisClient.eval).toHaveBeenCalledTimes(3);
      redisStore.clear();
    });

    it('falls back gracefully to in-memory storage when Redis is offline in non-production', async () => {
      const redisService = {
        getClient: () => ({ status: 'wait' }),
      } as unknown as RedisService;
      const configService = {
        get: vi.fn(() => 'development'),
      } as unknown as ConfigService<EnvConfig, true>;

      const storage = new RedisThrottlerStorage(redisService, configService);
      const r1 = await storage.increment('k1', 60000, 1, 60000, 'default');
      const r2 = await storage.increment('k1', 60000, 1, 60000, 'default');

      expect(r1.totalHits).toBe(1);
      expect(r1.isBlocked).toBe(false);
      expect(r2.totalHits).toBe(2);
      expect(r2.isBlocked).toBe(true);
    });

    it('enforces multi-tier @Throttle limits on CMS sync, Presets mutations, and Admin role update', () => {
      const reflector = new Reflector();
      const getMethod = (proto: object, name: string) =>
        Object.getOwnPropertyDescriptor(proto, name)?.value as (...args: unknown[]) => unknown;

      expect(
        reflector.get<number>(
          'THROTTLER:LIMITdefault',
          getMethod(CmsController.prototype, 'triggerSync'),
        ),
      ).toBe(10);
      expect(
        reflector.get<number>(
          'THROTTLER:LIMITdefault',
          getMethod(SyncTriggerController.prototype, 'triggerSync'),
        ),
      ).toBe(10);
      expect(
        reflector.get<number>(
          'THROTTLER:LIMITdefault',
          getMethod(PresetsController.prototype, 'create'),
        ),
      ).toBe(30);
      expect(
        reflector.get<number>(
          'THROTTLER:LIMITdefault',
          getMethod(AdminController.prototype, 'updateUserRole'),
        ),
      ).toBe(20);
    });

    it('formats 429 ThrottlerException with requestId in HttpExceptionFilter', () => {
      const filter = new HttpExceptionFilter();
      const headers = new Map<string, string>();
      const jsonFn = vi.fn();
      const statusFn = vi.fn(() => ({ json: jsonFn }));

      const host = {
        switchToHttp: () => ({
          getRequest: () => ({
            id: 'req-429-id',
            method: 'POST',
            url: '/api/v1/calculator/estimate',
            headers: {},
          }),
          getResponse: () => ({
            headersSent: false,
            getHeader: (name: string) => headers.get(name),
            setHeader: (name: string, val: string) => headers.set(name, val),
            status: statusFn,
          }),
        }),
      } as unknown as Parameters<HttpExceptionFilter['catch']>[1];

      filter.catch(new ThrottlerException('Too many requests, please try again later.'), host);

      expect(statusFn).toHaveBeenCalledWith(429);
      expect(jsonFn).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 429,
          message: 'Too many requests, please try again later.',
          requestId: 'req-429-id',
        }),
      );
      expect(headers.get(REQUEST_ID_HEADER_CANONICAL)).toBe('req-429-id');
    });
  });
});
