import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import { RedisService } from './redis.service.js';

const mockRedisInstance = {
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  eval: vi.fn(),
  ping: vi.fn(),
  quit: vi.fn(),
  on: vi.fn(),
};

vi.mock('ioredis', () => {
  const Redis = vi.fn(function MockRedis() {
    return mockRedisInstance;
  });
  return { Redis };
});

function createConfigService(redisUrl?: string): ConfigService<EnvConfig, true> {
  return {
    get: vi.fn((key: string) => (key === 'REDIS_URL' ? redisUrl : undefined)),
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('RedisService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fails fast when REDIS_URL is missing or invalid', () => {
    expect(() => new RedisService(createConfigService(undefined))).toThrow(
      'REDIS_URL environment variable is required',
    );
    expect(() => new RedisService(createConfigService('http://localhost:6379'))).toThrow(
      'REDIS_URL must use redis:// or rediss:// protocol',
    );
  });

  it('reads and writes JSON cache values with optional TTL', async () => {
    const service = new RedisService(createConfigService('redis://localhost:6379/0'));
    mockRedisInstance.set.mockResolvedValue('OK');
    mockRedisInstance.get.mockResolvedValue(JSON.stringify({ ok: true }));
    mockRedisInstance.del.mockResolvedValue(1);

    await service.setJson('health:t003', { ok: true }, 60);
    expect(mockRedisInstance.set).toHaveBeenCalledWith('health:t003', '{"ok":true}', 'EX', 60);

    const cached = await service.getJson<{ ok: boolean }>('health:t003');
    expect(cached).toEqual({ ok: true });

    const deleted = await service.del('health:t003');
    expect(deleted).toBe(1);
  });

  it('increments quota counter with atomic expire', async () => {
    const service = new RedisService(createConfigService('redis://localhost:6379/0'));
    mockRedisInstance.eval.mockResolvedValue(1);

    const count = await service.incrWithExpire('quota:user-1:2026-12-03', 86400);
    expect(count).toBe(1);
    expect(mockRedisInstance.eval).toHaveBeenCalledTimes(1);
  });

  it('returns ping status and latencyMs', async () => {
    const service = new RedisService(createConfigService('redis://localhost:6379/0'));
    mockRedisInstance.ping.mockResolvedValue('PONG');

    const res = await service.ping();
    expect(res.ok).toBe(true);
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
