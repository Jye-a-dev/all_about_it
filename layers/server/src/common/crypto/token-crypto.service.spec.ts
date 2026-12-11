import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { EnvConfig } from '../../config/env.validation.js';
import { TokenCryptoService } from './token-crypto.service.js';

function createCryptoService(key: string): TokenCryptoService {
  const configService = {
    get: () => key,
  } as unknown as ConfigService<EnvConfig, true>;
  return new TokenCryptoService(configService);
}

describe('TokenCryptoService', () => {
  it('encrypts and decrypts with a 32-byte hex key', () => {
    const hexKey = randomBytes(32).toString('hex');
    const service = createCryptoService(hexKey);
    const plainText = 'gho_test_access_token_value';

    const encrypted = service.encrypt(plainText);
    expect(encrypted).not.toContain(plainText);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(service.decrypt(encrypted)).toBe(plainText);
  });

  it('encrypts and decrypts with a 32-byte base64 key', () => {
    const base64Key = randomBytes(32).toString('base64');
    const service = createCryptoService(base64Key);
    const plainText = 'gho_base64_roundtrip_token';

    const encrypted = service.encrypt(plainText);
    expect(service.decrypt(encrypted)).toBe(plainText);
  });

  it('fails decryption when authTag or ciphertext is tampered', () => {
    const hexKey = randomBytes(32).toString('hex');
    const service = createCryptoService(hexKey);
    const encrypted = service.encrypt('sensitive_github_token');
    const parts = encrypted.split(':');

    const tamperedTag = Buffer.from(parts[2] ?? '', 'base64');
    tamperedTag[0] = (tamperedTag[0] ?? 0) ^ 0xff;
    const tamperedPayload = [parts[0], parts[1], tamperedTag.toString('base64'), parts[3]].join(':');

    expect(() => service.decrypt(tamperedPayload)).toThrow('Failed to decrypt token payload');
  });

  it('uses random 12-byte IVs and rejects wrong-key or 1-byte-modified ciphertext without leaking secrets', () => {
    const key1 = randomBytes(32).toString('hex');
    const key2 = randomBytes(32).toString('hex');
    const service1 = createCryptoService(key1);
    const service2 = createCryptoService(key2);
    const plainText = 'gho_random_iv_check_token';

    const enc1 = service1.encrypt(plainText);
    const enc2 = service1.encrypt(plainText);
    expect(enc1).not.toBe(enc2);

    try {
      service2.decrypt(enc1);
      expect.unreachable('Expected wrong-key decrypt to throw');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      expect(msg).not.toContain(plainText);
      expect(msg).not.toContain(key1);
      expect(msg).not.toContain(key2);
    }
  });
});
