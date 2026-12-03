import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../../config/env.validation.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RedisService } from '../../redis/redis.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const configService = {
    get: vi.fn(() => 'test'),
  } as unknown as ConfigService<EnvConfig, true>;

  it('returns status ok when database and redis are up', async () => {
    const prismaService = {
      ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 1 }),
    } as unknown as PrismaService;
    const redisService = {
      ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 1 }),
    } as unknown as RedisService;

    const controller = new HealthController(configService, prismaService, redisService);
    const result = await controller.check();

    expect(result.status).toBe('ok');
    expect(result.services).toEqual({ database: 'up', redis: 'up' });
  });

  it('returns status degraded when redis is down', async () => {
    const prismaService = {
      ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 1 }),
    } as unknown as PrismaService;
    const redisService = {
      ping: vi.fn().mockResolvedValue({ ok: false, latencyMs: 1 }),
    } as unknown as RedisService;

    const controller = new HealthController(configService, prismaService, redisService);
    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services).toEqual({ database: 'up', redis: 'down' });
  });
});
