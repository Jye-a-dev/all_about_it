import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { EnvConfig } from '../config/env.validation.js';

const INCR_WITH_EXPIRE_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const redisUrl = this.configService.get('REDIS_URL', { infer: true });
    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is required');
    }

    const parsed = new URL(redisUrl);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      throw new Error('REDIS_URL must use redis:// or rediss:// protocol');
    }

    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      ...(parsed.protocol === 'rediss:' ? { tls: { rejectUnauthorized: true } } : {}),
    });

    this.client.on('error', (error: Error) => {
      this.logger.error(`Redis connection error: ${error.message}`);
    });
  }

  getClient(): Redis {
    return this.client;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    if (raw === null) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async setJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const payload = JSON.stringify(value);
    if (ttlSeconds !== undefined && ttlSeconds > 0) {
      await this.client.set(key, payload, 'EX', Math.floor(ttlSeconds));
      return;
    }
    await this.client.set(key, payload);
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }
    return this.client.del(...keys);
  }

  async incrWithExpire(key: string, ttlSeconds: number): Promise<number> {
    const ttl = Math.max(1, Math.floor(ttlSeconds));
    const result = await this.client.eval(INCR_WITH_EXPIRE_LUA, 1, key, ttl);
    return Number(result);
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = performance.now();
    try {
      const response = await this.client.ping();
      return {
        ok: response === 'PONG',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    } catch {
      return {
        ok: false,
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
