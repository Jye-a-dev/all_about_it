import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const RESERVED_PORTS = [7000, 8000, 9000] as const;
const PLACEHOLDER_PATTERNS = ['change_me', '[project-ref]', '[password]', 'your_'] as const;

let devJwtSecretFallback: string | null = null;
let devTokenEncryptionKeyFallback: string | null = null;

function getDevJwtSecretFallback(): string {
  if (!devJwtSecretFallback) {
    devJwtSecretFallback = randomBytes(32).toString('hex');
  }
  return devJwtSecretFallback;
}

function getDevTokenEncryptionKeyFallback(): string {
  if (!devTokenEncryptionKeyFallback) {
    devTokenEncryptionKeyFallback = randomBytes(32).toString('hex');
  }
  return devTokenEncryptionKeyFallback;
}

export function isValid32ByteKey(value: string): boolean {
  const trimmed = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return true;
  }
  const base64Regex = /^[A-Za-z0-9+/]{43}=?$|^[A-Za-z0-9+/]{42}==$/;
  if (base64Regex.test(trimmed)) {
    return Buffer.from(trimmed, 'base64').length === 32;
  }
  return false;
}

function hasPlaceholderValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function isValidUrlWithProtocols(value: string, protocols: readonly string[]): boolean {
  try {
    const parsed = new URL(value);
    return protocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

function isExplicitHttpOrigin(raw: string): boolean {
  const value = raw.trim().replace(/\/+$/, '');
  if (value.length === 0 || value.includes('*')) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin === value;
  } catch {
    return false;
  }
}

const portSchema = (defaultPort: number) =>
  z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(defaultPort)
    .refine((port) => !RESERVED_PORTS.includes(port as (typeof RESERVED_PORTS)[number]), {
      message: 'Port is reserved for v_0.1.0+ (7000, 8000, 9000) and cannot be used',
    });

const productionRequiredKeys = [
  'JWT_SECRET',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'SMTP_USER',
  'SMTP_PASS',
  'TOKEN_ENCRYPTION_KEY',
  'GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
  'GOOGLE_DRIVE_ROOT_FOLDER_ID',
] as const;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: portSchema(3000),
    SERVER_PORT: portSchema(3000),
    APP_URL: z.string().url().default('http://localhost:3000'),
    API_PREFIX: z.string().trim().min(1).default('api'),
    SWAGGER_PATH: z.string().trim().min(1).default('docs'),
    ENABLE_SWAGGER: z.enum(['true', 'false']).optional(),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .trim()
      .min(1, 'CORS_ALLOWED_ORIGINS is required')
      .default('https://localhost,http://localhost:5000')
      .refine((value) => !value.split(',').some((origin) => origin.trim() === '*'), {
        message: 'CORS_ALLOWED_ORIGINS must not contain wildcard "*" when credentials are enabled',
      })
      .refine((value) => value.split(',').every((origin) => isExplicitHttpOrigin(origin)), {
        message:
          'CORS_ALLOWED_ORIGINS must be a comma-separated list of explicit http(s) origins (scheme://host[:port], no wildcard or path)',
      }),
    CORS_ORIGIN: z.string().trim().optional(),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('debug'),
    DATABASE_URL: z
      .string()
      .trim()
      .min(1, 'DATABASE_URL is required')
      .refine((value) => isValidUrlWithProtocols(value, ['postgresql:', 'postgres:']), {
        message: 'DATABASE_URL must be a valid postgresql:// connection string',
      })
      .refine((value) => !hasPlaceholderValue(value), {
        message: 'DATABASE_URL must not contain placeholder values',
      }),
    DIRECT_URL: z
      .string()
      .trim()
      .min(1, 'DIRECT_URL is required')
      .refine((value) => isValidUrlWithProtocols(value, ['postgresql:', 'postgres:']), {
        message: 'DIRECT_URL must be a valid postgresql:// connection string',
      })
      .refine((value) => !hasPlaceholderValue(value), {
        message: 'DIRECT_URL must not contain placeholder values',
      }),
    REDIS_PORT: portSchema(6379),
    REDIS_PASSWORD: z.string().optional().default(''),
    REDIS_URL: z
      .string()
      .trim()
      .min(1, 'REDIS_URL is required')
      .refine((value) => isValidUrlWithProtocols(value, ['redis:', 'rediss:']), {
        message: 'REDIS_URL must be a valid redis:// or rediss:// connection string',
      })
      .refine((value) => !hasPlaceholderValue(value), {
        message: 'REDIS_URL must not contain placeholder values',
      }),
    JWT_SECRET: z.string().optional().default(''),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('7d'),
    DEV_BASIC_PASSWORD: z.string().optional().default(''),
    DEV_ADMIN_EMAIL: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((value) => value.length === 0 || z.string().email().safeParse(value).success, {
        message: 'DEV_ADMIN_EMAIL must be a valid email address when provided',
      }),
    DEV_ADMIN_PASSWORD: z.string().optional().default(''),
    TEST_ADMIN_GITHUB_ID: z.string().trim().optional().default(''),
    GITHUB_CLIENT_ID: z.string().optional().default(''),
    GITHUB_CLIENT_SECRET: z.string().optional().default(''),
    GITHUB_TOKEN: z.string().optional().default(''),
    GITHUB_TELEMETRY_TOKEN: z.string().optional().default(''),
    GITHUB_CALLBACK_URL: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((value) => value.length === 0 || isValidUrlWithProtocols(value, ['http:', 'https:']), {
        message: 'GITHUB_CALLBACK_URL must be a valid http:// or https:// URL when provided',
      }),
    GOOGLE_CLIENT_ID: z.string().optional().default(''),
    GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
    GOOGLE_CALLBACK_URL: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((value) => value.length === 0 || isValidUrlWithProtocols(value, ['http:', 'https:']), {
        message: 'GOOGLE_CALLBACK_URL must be a valid http:// or https:// URL when provided',
      }),
    SMTP_HOST: z.string().trim().min(1).default('smtp.gmail.com'),
    SMTP_PORT: portSchema(587),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().trim().min(1).default('AllAboutIT <noreply@allaboutit.dev>'),
    CLIENT_PORTAL_URL: z
      .string()
      .trim()
      .default('http://localhost:5000')
      .refine((value) => isValidUrlWithProtocols(value, ['http:', 'https:']), {
        message: 'CLIENT_PORTAL_URL must be a valid http:// or https:// URL',
      }),
    TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
    GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: z.string().optional().default(''),
    GOOGLE_DRIVE_ROOT_FOLDER_ID: z.string().optional().default(''),
    GOOGLE_DRIVE_KNOWLEDGE_FOLDER_ID: z.string().optional().default(''),
    GOOGLE_DRIVE_PROGLANG_FOLDER_ID: z.string().optional().default(''),
    CMS_SYNC_CRON: z
      .string()
      .trim()
      .min(1, 'CMS_SYNC_CRON must not be empty')
      .default('0 */6 * * *')
      .refine((value) => value.split(/\s+/).length === 5, {
        message: 'CMS_SYNC_CRON must be a valid 5-field cron expression',
      }),
    CMS_SYNC_CRON_ENABLED: z.enum(['true', 'false']).optional(),
    AI_SERVICE_URL: z
      .string()
      .trim()
      .default('http://ai:3100')
      .refine((value) => isValidUrlWithProtocols(value, ['http:', 'https:']), {
        message: 'AI_SERVICE_URL must be a valid http:// or https:// URL',
      }),
    AI_DAILY_QUOTA_MEMBER: z.coerce.number().int().min(1).default(20),
    LLM_API_KEY: z.string().optional().default(''),
    EMBEDDING_PROVIDER: z.enum(['gemini', 'openai', 'disabled']).default('gemini'),
    EMBEDDING_API_KEY: z.string().optional().default(''),
    EMBEDDING_MODEL: z.string().trim().min(1).default('text-embedding-004'),
    EMBEDDING_DIMENSIONS: z.coerce.number().int().min(1).max(3072).default(768),
    EMBEDDING_CHUNK_SIZE: z.coerce.number().int().min(100).max(8000).default(1000),
    EMBEDDING_CHUNK_OVERLAP: z.coerce.number().int().min(0).max(2000).default(150),
    OBSERVE_APP_KEY: z.string().optional(),
    OBSERVE_APP_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'development') {
      if (
        !data.JWT_SECRET ||
        data.JWT_SECRET.trim().length === 0 ||
        hasPlaceholderValue(data.JWT_SECRET)
      ) {
        data.JWT_SECRET = getDevJwtSecretFallback();
      }
      if (
        !data.TOKEN_ENCRYPTION_KEY ||
        data.TOKEN_ENCRYPTION_KEY.trim().length === 0 ||
        hasPlaceholderValue(data.TOKEN_ENCRYPTION_KEY)
      ) {
        data.TOKEN_ENCRYPTION_KEY = getDevTokenEncryptionKeyFallback();
      }
    }

    if (
      data.TOKEN_ENCRYPTION_KEY &&
      data.TOKEN_ENCRYPTION_KEY.trim().length > 0 &&
      !isValid32ByteKey(data.TOKEN_ENCRYPTION_KEY)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['TOKEN_ENCRYPTION_KEY'],
        message: 'TOKEN_ENCRYPTION_KEY must be a valid 32-byte hex (64 chars) or base64 key',
      });
    }

    if (data.EMBEDDING_CHUNK_OVERLAP >= data.EMBEDDING_CHUNK_SIZE) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMBEDDING_CHUNK_OVERLAP'],
        message: 'EMBEDDING_CHUNK_OVERLAP must be less than EMBEDDING_CHUNK_SIZE',
      });
    }

    if (data.NODE_ENV !== 'production') {
      return;
    }

    if (data.CORS_ORIGIN !== undefined && data.CORS_ORIGIN.split(',').some((o) => o.trim() === '*')) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN must not contain wildcard "*" in production',
      });
    }

    if (data.DEV_ADMIN_EMAIL.trim().length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['DEV_ADMIN_EMAIL'],
        message: 'DEV_ADMIN_EMAIL must not be set in production',
      });
    }

    if (data.DEV_ADMIN_PASSWORD.trim().length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['DEV_ADMIN_PASSWORD'],
        message: 'DEV_ADMIN_PASSWORD must not be set in production',
      });
    }

    if (data.DEV_BASIC_PASSWORD.trim().length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['DEV_BASIC_PASSWORD'],
        message: 'DEV_BASIC_PASSWORD must not be set in production',
      });
    }

    if (data.EMBEDDING_PROVIDER !== 'disabled') {
      const effectiveEmbeddingKey = (data.EMBEDDING_API_KEY || data.LLM_API_KEY).trim();
      if (!effectiveEmbeddingKey) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMBEDDING_API_KEY'],
          message: 'EMBEDDING_API_KEY (or LLM_API_KEY) is required in production when EMBEDDING_PROVIDER is enabled',
        });
      } else if (hasPlaceholderValue(effectiveEmbeddingKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMBEDDING_API_KEY'],
          message: 'EMBEDDING_API_KEY must not use a placeholder value in production',
        });
      }
    }

    if (data.JWT_SECRET.trim().length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be at least 32 characters in production',
      });
    }

    for (const key of productionRequiredKeys) {
      const value = data[key];
      if (!value || value.trim().length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required in production`,
        });
      } else if (hasPlaceholderValue(value)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} must not use a placeholder value in production`,
        });
      }
    }
  });

export type EnvConfig = Omit<
  z.infer<typeof envSchema>,
  'CMS_SYNC_CRON_ENABLED' | 'ENABLE_SWAGGER'
> & {
  CMS_SYNC_CRON_ENABLED: boolean;
  ENABLE_SWAGGER: boolean;
};

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    // Only emit field names and reasons; never echo raw secret values.
    const formattedIssues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${formattedIssues}`);
  }

  const cronEnabled =
    parsed.data.CMS_SYNC_CRON_ENABLED !== undefined
      ? parsed.data.CMS_SYNC_CRON_ENABLED === 'true'
      : parsed.data.NODE_ENV === 'production';

  const swaggerEnabled =
    parsed.data.ENABLE_SWAGGER !== undefined
      ? parsed.data.ENABLE_SWAGGER === 'true'
      : parsed.data.NODE_ENV !== 'production';

  const appUrl = parsed.data.APP_URL.replace(/\/+$/, '');
  const apiPrefix = parsed.data.API_PREFIX.replace(/^\/+|\/+$/g, '');
  const githubCallbackUrl =
    parsed.data.GITHUB_CALLBACK_URL && parsed.data.GITHUB_CALLBACK_URL.length > 0
      ? parsed.data.GITHUB_CALLBACK_URL
      : `${appUrl}/${apiPrefix}/v1/auth/github/callback`;
  const googleCallbackUrl =
    parsed.data.GOOGLE_CALLBACK_URL && parsed.data.GOOGLE_CALLBACK_URL.length > 0
      ? parsed.data.GOOGLE_CALLBACK_URL
      : `${appUrl}/${apiPrefix}/v1/auth/google/callback`;

  return {
    ...parsed.data,
    GITHUB_CALLBACK_URL: githubCallbackUrl,
    GOOGLE_CALLBACK_URL: googleCallbackUrl,
    CMS_SYNC_CRON_ENABLED: cronEnabled,
    ENABLE_SWAGGER: swaggerEnabled,
  };
}
