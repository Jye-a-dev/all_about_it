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

interface MemoryCacheEntry {
  value: string;
  expiresAt: number | null;
}

export function extractRedisErrorReason(error: unknown): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      code?: unknown;
      message?: unknown;
      name?: unknown;
      errors?: Array<{ code?: unknown }>;
    };
    if (typeof errObj.code === 'string' && errObj.code.length > 0) {
      return errObj.code;
    }
    if (Array.isArray(errObj.errors) && typeof errObj.errors[0]?.code === 'string') {
      return errObj.errors[0].code;
    }
    if (typeof errObj.message === 'string' && errObj.message.length > 0) {
      return errObj.message;
    }
    if (typeof errObj.name === 'string' && errObj.name.length > 0) {
      return errObj.name;
    }
  }
  return 'ECONNREFUSED';
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly isProduction: boolean;
  private readonly memoryFallback = new Map<string, MemoryCacheEntry>();
  private hasLoggedDisconnect = false;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const redisUrl = this.configService.get('REDIS_URL', { infer: true });
    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is required');
    }

    const parsed = new URL(redisUrl);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      throw new Error('REDIS_URL must use redis:// or rediss:// protocol');
    }

    const nodeEnv =
      this.configService.get('NODE_ENV', { infer: true }) ??
      process.env.NODE_ENV ??
      'development';
    this.isProduction = nodeEnv === 'production';

    this.client = new Redis(redisUrl, {
      family: 4,
      lazyConnect: true,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      retryStrategy: (times: number) =>
        this.isProduction ? Math.min(times * 1000, 15000) : Math.min(times * 5000, 30000),
      ...(parsed.protocol === 'rediss:' ? { tls: { rejectUnauthorized: true } } : {}),
    });

    this.client.on('error', (error: unknown) => {
      if (this.hasLoggedDisconnect) {
        return;
      }
      this.hasLoggedDisconnect = true;
      const reason = extractRedisErrorReason(error);
      this.logger.warn(
        `Redis unavailable (${reason}).${this.isProduction ? '' : ' Using in-memory dev fallback until ready.'}`,
      );
    });

    this.client.on('ready', () => {
      if (this.hasLoggedDisconnect) {
        this.logger.log('Redis connection established');
      }
      this.hasLoggedDisconnect = false;
    });

    void this.client.connect().catch(() => {
      // Initial connection errors are handled by the 'error' listener without uncaught stack traces.
    });
  }

  private shouldUseFallback(): boolean {
    return !this.isProduction && this.client.status !== 'ready';
  }

  getClient(): Redis {
    return this.client;
  }

  async getValue(key: string): Promise<string | null> {
    if (this.shouldUseFallback()) {
      const entry = this.memoryFallback.get(key);
      if (!entry) {
        return null;
      }
      if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
        this.memoryFallback.delete(key);
        return null;
      }
      return entry.value;
    }

    return this.client.get(key);
  }

  async setValue(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.shouldUseFallback()) {
      const expiresAt =
        ttlSeconds !== undefined && ttlSeconds > 0
          ? Date.now() + Math.floor(ttlSeconds) * 1000
          : null;
      this.memoryFallback.set(key, { value, expiresAt });
      return;
    }

    if (ttlSeconds !== undefined && ttlSeconds > 0) {
      await this.client.set(key, value, 'EX', Math.floor(ttlSeconds));
      return;
    }
    await this.client.set(key, value);
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (this.shouldUseFallback()) {
      const entry = this.memoryFallback.get(key);
      if (!entry) {
        return null;
      }
      if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
        this.memoryFallback.delete(key);
        return null;
      }
      return JSON.parse(entry.value) as T;
    }

    const raw = await this.client.get(key);
    if (raw === null) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async setJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const payload = JSON.stringify(value);
    if (this.shouldUseFallback()) {
      const expiresAt =
        ttlSeconds !== undefined && ttlSeconds > 0
          ? Date.now() + Math.floor(ttlSeconds) * 1000
          : null;
      this.memoryFallback.set(key, { value: payload, expiresAt });
      return;
    }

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
    if (this.shouldUseFallback()) {
      let deleted = 0;
      for (const key of keys) {
        if (this.memoryFallback.delete(key)) {
          deleted += 1;
        }
      }
      return deleted;
    }

    return this.client.del(...keys);
  }

  async ttl(key: string): Promise<number> {
    if (this.shouldUseFallback()) {
      const entry = this.memoryFallback.get(key);
      if (!entry) {
        return -2;
      }
      if (entry.expiresAt === null) {
        return -1;
      }
      const remainingMs = entry.expiresAt - Date.now();
      if (remainingMs <= 0) {
        this.memoryFallback.delete(key);
        return -2;
      }
      return Math.max(1, Math.ceil(remainingMs / 1000));
    }

    return this.client.ttl(key);
  }

  async delByPrefix(prefix: string): Promise<number> {
    if (!prefix) {
      return 0;
    }

    if (this.shouldUseFallback()) {
      let deleted = 0;
      for (const key of Array.from(this.memoryFallback.keys())) {
        if (key.startsWith(prefix)) {
          this.memoryFallback.delete(key);
          deleted += 1;
        }
      }
      return deleted;
    }

    let cursor = '0';
    let deleted = 0;
    do {
      const [nextCursor, keys] = await this.client.scan(
        cursor,
        'MATCH',
        `${prefix}*`,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        deleted += await this.client.del(...keys);
      }
    } while (cursor !== '0');

    return deleted;
  }

  async incrWithExpire(key: string, ttlSeconds: number): Promise<number> {
    const ttl = Math.max(1, Math.floor(ttlSeconds));
    if (this.shouldUseFallback()) {
      const now = Date.now();
      const existing = this.memoryFallback.get(key);
      if (!existing || (existing.expiresAt !== null && now >= existing.expiresAt)) {
        this.memoryFallback.set(key, { value: '1', expiresAt: now + ttl * 1000 });
        return 1;
      }
      const parsed = Number.parseInt(existing.value, 10);
      const next = Number.isNaN(parsed) ? 1 : parsed + 1;
      this.memoryFallback.set(key, { value: String(next), expiresAt: existing.expiresAt });
      return next;
    }

    const result = await this.client.eval(INCR_WITH_EXPIRE_LUA, 1, key, ttl);
    return Number(result);
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = performance.now();
    if (this.client.status !== 'ready') {
      return {
        ok: false,
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }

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
    if (this.client.status === 'ready') {
      await this.client.quit();
      return;
    }
    this.client.disconnect();
  }
}
