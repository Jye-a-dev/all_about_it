import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.validation.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const CIPHER_VERSION = 'v1';

export function parseEncryptionKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  const base64Regex = /^[A-Za-z0-9+/]{43}=?$|^[A-Za-z0-9+/]{42}==$/;
  if (base64Regex.test(trimmed)) {
    const decoded = Buffer.from(trimmed, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }
  }

  throw new Error('TOKEN_ENCRYPTION_KEY must be a valid 32-byte hex or base64 string');
}

@Injectable()
export class TokenCryptoService {
  private readonly key: Buffer;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const rawKey = this.configService.get('TOKEN_ENCRYPTION_KEY', { infer: true });
    this.key = parseEncryptionKey(rawKey);
  }

  encrypt(plainText: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv, { authTagLength: AUTH_TAG_LENGTH });
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
      CIPHER_VERSION,
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  }

  decrypt(cipherText: string): string {
    const parts = cipherText.split(':');
    if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
      throw new Error('Invalid encrypted token payload format');
    }

    const iv = Buffer.from(parts[1] ?? '', 'base64');
    const authTag = Buffer.from(parts[2] ?? '', 'base64');
    const encrypted = Buffer.from(parts[3] ?? '', 'base64');

    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error('Invalid encrypted token metadata length');
    }

    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, iv, {
        authTagLength: AUTH_TAG_LENGTH,
      });
      decipher.setAuthTag(authTag);

      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    } catch {
      throw new Error('Failed to decrypt token payload');
    }
  }
}
