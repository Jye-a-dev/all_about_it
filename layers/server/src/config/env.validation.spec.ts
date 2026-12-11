import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation.js';

const baseValidEnv = {
  NODE_ENV: 'development',
  PORT: '3000',
  SERVER_PORT: '3000',
  APP_URL: 'http://localhost:3000',
  API_PREFIX: 'api',
  SWAGGER_PATH: 'docs',
  CORS_ALLOWED_ORIGINS: 'https://localhost,http://localhost:5000',
  LOG_LEVEL: 'debug',
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/allaboutit',
  DIRECT_URL: 'postgresql://user:secret@localhost:5432/allaboutit',
  REDIS_URL: 'redis://localhost:6379/0',
};

describe('validateEnv', () => {
  it('accepts valid development configuration without production-only secrets and populates dev fallbacks', () => {
    const parsed = validateEnv(baseValidEnv);
    expect(parsed.PORT).toBe(3000);
    expect(parsed.SERVER_PORT).toBe(3000);
    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(parsed.TOKEN_ENCRYPTION_KEY).toMatch(/^[0-9a-fA-F]{64}$/);
    expect(parsed.CMS_SYNC_CRON).toBe('0 */6 * * *');
    expect(parsed.CMS_SYNC_CRON_ENABLED).toBe(false);
  });

  it('rejects invalid CMS_SYNC_CRON format and defaults CMS_SYNC_CRON_ENABLED to true in production', () => {
    expect(() =>
      validateEnv({ ...baseValidEnv, CMS_SYNC_CRON: 'invalid-cron' }),
    ).toThrow(/CMS_SYNC_CRON/);

    const prodParsed = validateEnv({
      ...baseValidEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(32),
      GITHUB_CLIENT_ID: 'gh-client-id',
      GITHUB_CLIENT_SECRET: 'gh-client-secret',
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
      SMTP_USER: 'noreply@allaboutit.dev',
      SMTP_PASS: 'smtp-app-password',
      TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
      GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
      GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-id',
      EMBEDDING_API_KEY: 'prod-embed-key',
    });
    expect(prodParsed.CMS_SYNC_CRON_ENABLED).toBe(true);
    expect(prodParsed.GOOGLE_DRIVE_ROOT_FOLDER_ID).toBe('root-folder-id');

    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        JWT_SECRET: 'a'.repeat(32),
        GITHUB_CLIENT_ID: 'gh-client-id',
        GITHUB_CLIENT_SECRET: 'gh-client-secret',
        GOOGLE_CLIENT_ID: 'google-client-id',
        GOOGLE_CLIENT_SECRET: 'google-client-secret',
        SMTP_USER: 'noreply@allaboutit.dev',
        SMTP_PASS: 'smtp-app-password',
        TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
        GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
        EMBEDDING_API_KEY: 'prod-embed-key',
      }),
    ).toThrow(/GOOGLE_DRIVE_ROOT_FOLDER_ID/);
  });

  it('rejects invalid TOKEN_ENCRYPTION_KEY format', () => {
    expect(() =>
      validateEnv({ ...baseValidEnv, TOKEN_ENCRYPTION_KEY: 'too-short-key' }),
    ).toThrow(/TOKEN_ENCRYPTION_KEY/);
  });

  it('rejects reserved v_0.1.0+ ports (7000, 8000, 9000)', () => {
    expect(() => validateEnv({ ...baseValidEnv, PORT: '7000' })).toThrow(/PORT/);
    expect(() => validateEnv({ ...baseValidEnv, SERVER_PORT: '8000' })).toThrow(/SERVER_PORT/);
    expect(() => validateEnv({ ...baseValidEnv, PORT: '9000' })).toThrow(/PORT/);
  });

  it('rejects wildcard CORS_ALLOWED_ORIGINS when credentials are enabled', () => {
    expect(() => validateEnv({ ...baseValidEnv, CORS_ALLOWED_ORIGINS: '*' })).toThrow(
      /CORS_ALLOWED_ORIGINS/,
    );
  });

  it('requires non-placeholder Auth and CMS secrets in production without leaking values', () => {
    const secretMarker = 'super_secret_should_not_appear_in_error';
    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        DATABASE_URL: `postgresql://user:${secretMarker}@localhost:5432/allaboutit`,
        JWT_SECRET: 'change_me_min_32_chars_jwt_secret',
      }),
    ).toThrow(/JWT_SECRET/);

    try {
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        REDIS_URL: `redis://:${secretMarker}@localhost:6379/0`,
        JWT_SECRET: '',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain(secretMarker);
    }
  });

  it('rejects EMBEDDING_CHUNK_OVERLAP >= EMBEDDING_CHUNK_SIZE', () => {
    expect(() =>
      validateEnv({
        ...baseValidEnv,
        EMBEDDING_CHUNK_SIZE: '500',
        EMBEDDING_CHUNK_OVERLAP: '500',
      }),
    ).toThrow(/EMBEDDING_CHUNK_OVERLAP/);
  });

  it('allows production startup when DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD are absent', () => {
    const prodParsed = validateEnv({
      ...baseValidEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(32),
      GITHUB_CLIENT_ID: 'gh-client-id',
      GITHUB_CLIENT_SECRET: 'gh-client-secret',
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
      SMTP_USER: 'noreply@allaboutit.dev',
      SMTP_PASS: 'smtp-app-password',
      TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
      GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
      GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-id',
      EMBEDDING_API_KEY: 'prod-embed-key',
    });

    expect(prodParsed.NODE_ENV).toBe('production');
    expect(prodParsed.DEV_ADMIN_EMAIL).toBe('');
    expect(prodParsed.DEV_ADMIN_PASSWORD).toBe('');
  });

  it('fails fast in production when DEV_ADMIN_EMAIL or DEV_ADMIN_PASSWORD is set without leaking password', () => {
    const secretPassword = 'super_secret_dev_admin_password_123';
    const baseProdEnv = {
      ...baseValidEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(32),
      GITHUB_CLIENT_ID: 'gh-client-id',
      GITHUB_CLIENT_SECRET: 'gh-client-secret',
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
      SMTP_USER: 'noreply@allaboutit.dev',
      SMTP_PASS: 'smtp-app-password',
      TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
      GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
      GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-id',
      EMBEDDING_API_KEY: 'prod-embed-key',
    };

    expect(() =>
      validateEnv({
        ...baseProdEnv,
        DEV_ADMIN_EMAIL: 'admin@allaboutit.local',
      }),
    ).toThrow(/DEV_ADMIN_EMAIL/);

    try {
      validateEnv({
        ...baseProdEnv,
        DEV_ADMIN_EMAIL: 'admin@allaboutit.local',
        DEV_ADMIN_PASSWORD: secretPassword,
      });
      expect.unreachable('Expected validateEnv to fail fast in production');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toContain('DEV_ADMIN_PASSWORD');
      expect(message).not.toContain(secretPassword);
    }

    try {
      validateEnv({
        ...baseProdEnv,
        DEV_BASIC_PASSWORD: secretPassword,
      });
      expect.unreachable('Expected validateEnv to fail fast for DEV_BASIC_PASSWORD in production');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toContain('DEV_BASIC_PASSWORD');
      expect(message).not.toContain(secretPassword);
    }
  });

  it('disables Swagger by default in production unless ENABLE_SWAGGER=true', () => {
    const devParsed = validateEnv(baseValidEnv);
    expect(devParsed.ENABLE_SWAGGER).toBe(true);

    const prodBase = {
      ...baseValidEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(32),
      GITHUB_CLIENT_ID: 'gh-client-id',
      GITHUB_CLIENT_SECRET: 'gh-client-secret',
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
      SMTP_USER: 'noreply@allaboutit.dev',
      SMTP_PASS: 'smtp-app-password',
      TOKEN_ENCRYPTION_KEY: 'b'.repeat(64),
      GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: 'e30=',
      GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-id',
      EMBEDDING_API_KEY: 'prod-embed-key',
    };

    expect(validateEnv(prodBase).ENABLE_SWAGGER).toBe(false);
    expect(validateEnv({ ...prodBase, ENABLE_SWAGGER: 'true' }).ENABLE_SWAGGER).toBe(true);
  });
});
