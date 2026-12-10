import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface.js';
import type { EnvConfig } from '../../config/env.validation.js';
import { extractRedisErrorReason, RedisService } from '../../redis/redis.service.js';

const THROTTLE_INCR_LUA = `
local key = KEYS[1]
local ttl_ms = tonumber(ARGV[1])
local total = redis.call('INCR', key)
if total == 1 then
  redis.call('PEXPIRE', key, ttl_ms)
end
local pttl = redis.call('PTTL', key)
if pttl < 0 then
  redis.call('PEXPIRE', key, ttl_ms)
  pttl = ttl_ms
end
return { total, pttl }
`;

interface MemoryThrottleEntry {
  totalHits: number;
  expiresAt: number;
}

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly memoryFallback = new Map<string, MemoryThrottleEntry>();
  private readonly isProduction: boolean;

  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {
    const nodeEnv =
      this.configService.get('NODE_ENV', { infer: true }) ??
      process.env.NODE_ENV ??
      'development';
    this.isProduction = nodeEnv === 'production';
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const ttlMs = Math.max(1000, Math.floor(ttl));
    const redisKey = `throttle:${throttlerName}:${key}`;
    const client = this.redisService.getClient();

    if (client.status === 'ready') {
      try {
        const result = (await client.eval(
          THROTTLE_INCR_LUA,
          1,
          redisKey,
          ttlMs,
        )) as [number, number];
        const totalHits = Number(result[0]);
        const pttlMs = Math.max(1, Number(result[1]));
        const timeToExpire = Math.max(1, Math.ceil(pttlMs / 1000));
        const isBlocked = totalHits > limit;
        const blockSeconds = Math.max(timeToExpire, Math.ceil(blockDuration / 1000));

        return {
          totalHits,
          timeToExpire,
          isBlocked,
          timeToBlockExpire: isBlocked ? blockSeconds : 0,
        };
      } catch (error) {
        if (this.isProduction) {
          throw error;
        }
        this.logger.warn(
          `Redis throttler failed (${extractRedisErrorReason(error)}); using non-production memory fallback.`,
        );
      }
    } else if (this.isProduction) {
      this.logger.error('Redis client is not ready in production for distributed rate limiting');
    }

    return this.incrementInMemory(redisKey, ttlMs, limit, blockDuration);
  }

  private incrementInMemory(
    redisKey: string,
    ttlMs: number,
    limit: number,
    blockDuration: number,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    const existing = this.memoryFallback.get(redisKey);

    let entry: MemoryThrottleEntry;
    if (!existing || now >= existing.expiresAt) {
      entry = { totalHits: 1, expiresAt: now + ttlMs };
    } else {
      entry = { totalHits: existing.totalHits + 1, expiresAt: existing.expiresAt };
    }

    this.memoryFallback.set(redisKey, entry);

    const remainingMs = Math.max(1, entry.expiresAt - now);
    const timeToExpire = Math.max(1, Math.ceil(remainingMs / 1000));
    const isBlocked = entry.totalHits > limit;
    const blockSeconds = Math.max(timeToExpire, Math.ceil(blockDuration / 1000));

    return {
      totalHits: entry.totalHits,
      timeToExpire,
      isBlocked,
      timeToBlockExpire: isBlocked ? blockSeconds : 0,
    };
  }
}
