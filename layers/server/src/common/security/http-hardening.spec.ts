import 'reflect-metadata';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  type INestApplication,
  Post,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CreatePresetDto } from '../../presets/dto/presets.dto.js';
import { assertSafePresetPayload } from './env-injection.validator.js';
import { configureHttpHardening } from './http-hardening.js';

type SupertestTarget = Parameters<typeof request>[0];

@Controller('v1/test-hardening')
class HardeningProbeController {
  @Get('ping')
  ping(): { ok: boolean } {
    return { ok: true };
  }

  @Post('echo')
  @HttpCode(HttpStatus.OK)
  echo(@Body() body: Record<string, unknown>): { size: number } {
    return { size: JSON.stringify(body).length };
  }

  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  @Post('throttled')
  @HttpCode(HttpStatus.OK)
  throttled(): { ok: boolean } {
    return { ok: true };
  }

  @Post('presets-probe')
  @HttpCode(HttpStatus.CREATED)
  presetsProbe(@Body() body: CreatePresetDto): { ok: boolean } {
    assertSafePresetPayload(body);
    return { ok: true };
  }
}

async function createHardenedTestApp(options: {
  nodeEnv: 'development' | 'production';
  enableSwagger: boolean;
}): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ThrottlerModule.forRoot([
        {
          name: 'default',
          ttl: 60_000,
          limit: 120,
        },
      ]),
    ],
    controllers: [HardeningProbeController],
    providers: [
      {
        provide: APP_GUARD,
        useClass: (await import('../throttler/app-throttler.guard.js')).AppThrottlerGuard,
      },
    ],
  }).compile();

  const app = moduleRef.createNestApplication({ bodyParser: false });
  configureHttpHardening(app, {
    nodeEnv: options.nodeEnv,
    apiPrefix: 'api',
    corsAllowedOrigins: 'https://localhost,http://localhost:5000',
    clientPortalUrl: 'http://localhost:5000',
    enableSwagger: options.enableSwagger,
    swaggerPath: 'docs',
  });
  await app.init();
  return app;
}

describe('HTTP Hardening, Payload Limit, Swagger Gate, CORS & Throttle Envelope (T-017)', () => {
  describe('Production mode (NODE_ENV=production)', () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await createHardenedTestApp({ nodeEnv: 'production', enableSwagger: true });
    });

    afterAll(async () => {
      await app.close();
    });

    it('sets Helmet security headers, HSTS, and removes X-Powered-By', async () => {
      const res = await request(app.getHttpServer() as SupertestTarget).get('/api/v1/test-hardening/ping');
      expect(res.status).toBe(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('enforces CORS whitelist and rejects unknown origins without 500 or stack trace', async () => {
      const allowed = await request(app.getHttpServer() as SupertestTarget)
        .get('/api/v1/test-hardening/ping')
        .set('Origin', 'http://localhost:5000');
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5000');
      expect(allowed.headers['access-control-allow-credentials']).toBe('true');

      const blocked = await request(app.getHttpServer() as SupertestTarget)
        .get('/api/v1/test-hardening/ping')
        .set('Origin', 'https://evil.example.com');
      expect(blocked.status).toBe(200);
      expect(blocked.headers['access-control-allow-origin']).toBeUndefined();

      const preflight = await request(app.getHttpServer() as SupertestTarget)
        .options('/api/v1/test-hardening/echo')
        .set('Origin', 'http://localhost:5000')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type,Authorization,X-Requested-With,X-CSRF-Token');
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-headers']).toContain('X-Requested-With');
      expect(preflight.headers['access-control-allow-headers']).toContain('X-CSRF-Token');
    });

    it('hides Swagger /docs, /docs-json, /docs-yaml in production (404 JSON envelope)', async () => {
      for (const path of ['/docs', '/docs-json', '/docs-yaml']) {
        const res = await request(app.getHttpServer() as SupertestTarget).get(path);
        expect(res.status).toBe(404);
        expect(res.body).toMatchObject({
          success: false,
          statusCode: 404,
          error: 'NOT_FOUND',
          path,
        });
        expect((res.body as Record<string, unknown>).stack).toBeUndefined();
      }
    });

    it('rejects JSON payloads > 1MB with 413 PAYLOAD_TOO_LARGE envelope and no stack trace', async () => {
      const oversized = { data: 'a'.repeat(1_100_000) };
      const res = await request(app.getHttpServer() as SupertestTarget)
        .post('/api/v1/test-hardening/echo')
        .send(oversized);

      expect(res.status).toBe(413);
      expect(res.body).toMatchObject({
        success: false,
        statusCode: 413,
        error: 'PAYLOAD_TOO_LARGE',
        path: '/api/v1/test-hardening/echo',
      });
      expect((res.body as Record<string, unknown>).stack).toBeUndefined();
    });

    it('blocks Env/Command Injection payloads on Presets endpoint with 400 ENV_INJECTION_BLOCKED envelope', async () => {
      const baseBody: CreatePresetDto = {
        title: 'Clean Preset',
        scale: 'Solo',
        selectedLayersJson: { server: 'server-nestjs' },
      };

      const hostilePayloads: Array<Record<string, unknown>> = [
        { ...baseBody, generatedEnv: 'NODE_OPTIONS=--require=/tmp/evil.js' },
        { ...baseBody, generatedEnv: 'LD_PRELOAD=/tmp/x.so' },
        { ...baseBody, generatedEnv: 'PATH=/evil:$PATH' },
        { ...baseBody, generatedEnv: 'APP_NAME=$(whoami)' },
        { ...baseBody, generatedEnv: 'APP_NAME=`id`' },
        { ...baseBody, generatedEnv: 'APP_NAME=safe\0evil' },
        { ...baseBody, generatedEnv: 'APP_NAME=safe\r\nADMIN_SECRET=1' },
        { ...baseBody, title: 'Preset\nADMIN_SECRET=1' },
        { ...baseBody, field: '$(whoami)' },
      ];

      for (const payload of hostilePayloads) {
        const res = await request(app.getHttpServer() as SupertestTarget)
          .post('/api/v1/test-hardening/presets-probe')
          .send(payload);

        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({
          success: false,
          statusCode: 400,
          error: 'ENV_INJECTION_BLOCKED',
          path: '/api/v1/test-hardening/presets-probe',
        });
        expect((res.body as Record<string, unknown>).stack).toBeUndefined();
        expect(JSON.stringify(res.body)).not.toContain('ADMIN_SECRET');
        expect(JSON.stringify(res.body)).not.toContain('/tmp/evil.js');
      }
    });

    it('returns 429 TOO_MANY_REQUESTS with Retry-After and no stack trace when @Throttle limit is exceeded', async () => {
      const server = app.getHttpServer() as SupertestTarget;
      await request(server).post('/api/v1/test-hardening/throttled').expect(200);
      await request(server).post('/api/v1/test-hardening/throttled').expect(200);
      const limited = await request(server).post('/api/v1/test-hardening/throttled');

      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
      expect(limited.body).toMatchObject({
        success: false,
        statusCode: 429,
        error: 'TOO_MANY_REQUESTS',
        path: '/api/v1/test-hardening/throttled',
      });
      expect((limited.body as Record<string, unknown>).stack).toBeUndefined();
    });
  });

  describe('Non-production mode (NODE_ENV=development)', () => {
    let devApp: INestApplication;

    beforeAll(async () => {
      devApp = await createHardenedTestApp({ nodeEnv: 'development', enableSwagger: true });
    });

    afterAll(async () => {
      await devApp.close();
    });

    it('mounts Swagger /docs-json when NODE_ENV !== production and enableSwagger=true', async () => {
      const res = await request(devApp.getHttpServer() as SupertestTarget).get('/docs-json');
      expect(res.status).toBe(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });
});
