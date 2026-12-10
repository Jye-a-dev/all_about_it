import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import { RedisService } from './redis.service.js';

const mockRedisInstance = {
  status: 'ready' as string,
  connect: vi.fn().mockResolvedValue(undefined),
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  eval: vi.fn(),
  ping: vi.fn(),
  quit: vi.fn(),
  disconnect: vi.fn(),
  on: vi.fn(),
};

vi.mock('ioredis', () => {
  const Redis = vi.fn(function MockRedis() {
    return mockRedisInstance;
  });
  return { Redis };
});

function createConfigService(
  redisUrl?: string,
  nodeEnv: 'development' | 'production' | 'test' = 'development',
): ConfigService<EnvConfig, true> {
  return {
    get: vi.fn((key: string) => {
      if (key === 'REDIS_URL') return redisUrl;
      if (key === 'NODE_ENV') return nodeEnv;
      return undefined;
    }),
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('RedisService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    mockRedisInstance.status = 'ready';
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

  it('uses in-memory fallback with TTL when Redis is offline in development', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'));
    mockRedisInstance.status = 'reconnecting';

    const service = new RedisService(
      createConfigService('redis://localhost:6379/0', 'development'),
    );

    await service.setJson('oauth:state:123', { redirect: '/dashboard' }, 5);
    expect(mockRedisInstance.set).not.toHaveBeenCalled();

    const cached = await service.getJson<{ redirect: string }>('oauth:state:123');
    expect(cached).toEqual({ redirect: '/dashboard' });

    const count1 = await service.incrWithExpire('quota:user-1:2026-12-04', 10);
    const count2 = await service.incrWithExpire('quota:user-1:2026-12-04', 10);
    expect(count1).toBe(1);
    expect(count2).toBe(2);
    expect(mockRedisInstance.eval).not.toHaveBeenCalled();

    vi.advanceTimersByTime(6000);
    expect(await service.getJson('oauth:state:123')).toBeNull();
    expect(await service.incrWithExpire('quota:user-1:2026-12-04', 10)).toBe(3);

    vi.advanceTimersByTime(5000);
    expect(await service.incrWithExpire('quota:user-1:2026-12-04', 10)).toBe(1);

    const deleted = await service.del('quota:user-1:2026-12-04', 'missing-key');
    expect(deleted).toBe(1);

    const health = await service.ping();
    expect(health.ok).toBe(false);
    expect(mockRedisInstance.ping).not.toHaveBeenCalled();
  });

  it('does not use in-memory fallback when NODE_ENV is production', async () => {
    mockRedisInstance.status = 'reconnecting';
    mockRedisInstance.get.mockRejectedValue(new Error('Connection is closed'));

    const service = new RedisService(
      createConfigService('redis://localhost:6379/0', 'production'),
    );

    await expect(service.getJson('oauth:state:123')).rejects.toThrow('Connection is closed');
    const health = await service.ping();
    expect(health.ok).toBe(false);
  });
});
