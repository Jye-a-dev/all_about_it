import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import type { RedisService } from '../redis/redis.service.js';
import {
  AUTH_OTP_ALPHABET,
  AUTH_OTP_CODE_PREFIX,
  AUTH_OTP_COOLDOWN_PREFIX,
} from './auth.constants.js';
import { EmailOtpService } from './email-otp.service.js';

describe('EmailOtpService', () => {
  let redisStore: Map<string, string>;
  let redisTtl: Map<string, number>;
  let emailOtpService: EmailOtpService;

  beforeEach(() => {
    redisStore = new Map<string, string>();
    redisTtl = new Map<string, number>();

    const redisClient = {
      get: vi.fn((key: string) => Promise.resolve(redisStore.get(key) ?? null)),
      set: vi.fn((key: string, value: string, _exFlag?: string, ttl?: number) => {
        redisStore.set(key, value);
        if (ttl) redisTtl.set(key, ttl);
        return Promise.resolve('OK');
      }),
      ttl: vi.fn((key: string) => Promise.resolve(redisTtl.get(key) ?? 60)),
      incr: vi.fn((key: string) => {
        const next = Number(redisStore.get(key) ?? '0') + 1;
        redisStore.set(key, String(next));
        return Promise.resolve(next);
      }),
      expire: vi.fn((key: string, ttl: number) => {
        redisTtl.set(key, ttl);
        return Promise.resolve(1);
      }),
    };

    const redisService = {
      getClient: () => redisClient,
      getJson: vi.fn((key: string) => {
        const raw = redisStore.get(key);
        return Promise.resolve(raw ? (JSON.parse(raw) as unknown) : null);
      }),
      setJson: vi.fn((key: string, value: unknown, ttl?: number) => {
        redisStore.set(key, JSON.stringify(value));
        if (ttl) redisTtl.set(key, ttl);
        return Promise.resolve();
      }),
      del: vi.fn((key: string) => {
        redisTtl.delete(key);
        return Promise.resolve(redisStore.delete(key) ? 1 : 0);
      }),
    } as unknown as RedisService;

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => {
        if (key === 'NODE_ENV') return 'development';
        if (key === 'SMTP_USER') return '';
        if (key === 'SMTP_PASS') return '';
        return '';
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    emailOtpService = new EmailOtpService(redisService, configService);
  });

  it('generates 6-character uppercase code excluding ambiguous characters (0, O, 1, I, L)', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = emailOtpService.generateCode();
      expect(code).toHaveLength(6);
      expect(code).toMatch(/^[A-Z2-9]{6}$/);
      for (const ch of code) {
        expect(AUTH_OTP_ALPHABET.includes(ch)).toBe(true);
        expect(['0', 'O', '1', 'I', 'L']).not.toContain(ch);
      }
    }
  });

  it('stores hashed OTP in Redis (never plaintext) and enforces 60s cooldown', async () => {
    const res = await emailOtpService.requestCode('  User@Example.COM ', '127.0.0.1');
    expect(res).toEqual({
      sent: true,
      expiresInSeconds: 300,
      cooldownSeconds: 60,
    });

    const storedRaw = redisStore.get(`${AUTH_OTP_CODE_PREFIX}user@example.com`);
    expect(storedRaw).toBeTruthy();
    const parsed = JSON.parse(storedRaw!) as { hash: string; attempts: number };
    expect(parsed.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(parsed.attempts).toBe(0);
    expect(redisStore.has(`${AUTH_OTP_COOLDOWN_PREFIX}user@example.com`)).toBe(true);

    await expect(emailOtpService.requestCode('user@example.com', '127.0.0.1')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
  });

  it('verifies valid code once and deletes key (one-time use)', async () => {
    const generateSpy = vi.spyOn(emailOtpService, 'generateCode').mockReturnValue('K7M9P2');
    await emailOtpService.requestCode('member@example.com', '10.0.0.1');
    generateSpy.mockRestore();

    const verifiedEmail = await emailOtpService.verifyCode('MEMBER@example.com', ' k7m9p2 ');
    expect(verifiedEmail).toBe('member@example.com');
    expect(redisStore.has(`${AUTH_OTP_CODE_PREFIX}member@example.com`)).toBe(false);

    await expect(emailOtpService.verifyCode('member@example.com', 'K7M9P2')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('locks and deletes OTP after 5 failed verification attempts (429)', async () => {
    const generateSpy = vi.spyOn(emailOtpService, 'generateCode').mockReturnValue('K7M9P2');
    await emailOtpService.requestCode('locked@example.com', '10.0.0.2');
    generateSpy.mockRestore();

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await expect(emailOtpService.verifyCode('locked@example.com', 'WRONG1')).rejects.toThrow(
        UnauthorizedException,
      );
    }

    try {
      await emailOtpService.verifyCode('locked@example.com', 'WRONG1');
      expect.fail('Expected 429 Too Many Requests on 5th failed attempt');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    expect(redisStore.has(`${AUTH_OTP_CODE_PREFIX}locked@example.com`)).toBe(false);
  });
});
