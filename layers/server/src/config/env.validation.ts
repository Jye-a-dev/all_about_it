import { z } from 'zod';

const RESERVED_PORTS = [7000, 8000, 9000] as const;
const PLACEHOLDER_PATTERNS = ['change_me', '[project-ref]', '[password]', 'your_'] as const;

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
  'TOKEN_ENCRYPTION_KEY',
  'GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
  'GOOGLE_SHEETS_FRAMEWORK_ID',
  'GOOGLE_DRIVE_KNOWLEDGE_FOLDER_ID',
  'GOOGLE_DRIVE_PROGLANG_FOLDER_ID',
] as const;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: portSchema(3000),
    SERVER_PORT: portSchema(3000),
    APP_URL: z.string().url().default('http://localhost:3000'),
    API_PREFIX: z.string().trim().min(1).default('api'),
    SWAGGER_PATH: z.string().trim().min(1).default('docs'),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .trim()
      .min(1, 'CORS_ALLOWED_ORIGINS is required')
      .default('https://localhost,http://localhost:5000')
      .refine((value) => !value.split(',').some((origin) => origin.trim() === '*'), {
        message: 'CORS_ALLOWED_ORIGINS must not contain wildcard "*" when credentials are enabled',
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
    GITHUB_CLIENT_ID: z.string().optional().default(''),
    GITHUB_CLIENT_SECRET: z.string().optional().default(''),
    TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
    GOOGLE_SERVICE_ACCOUNT_JSON_BASE64: z.string().optional().default(''),
    GOOGLE_SHEETS_FRAMEWORK_ID: z.string().optional().default(''),
    GOOGLE_DRIVE_KNOWLEDGE_FOLDER_ID: z.string().optional().default(''),
    GOOGLE_DRIVE_PROGLANG_FOLDER_ID: z.string().optional().default(''),
    AI_SERVICE_URL: z
      .string()
      .trim()
      .default('http://ai:3100')
      .refine((value) => isValidUrlWithProtocols(value, ['http:', 'https:']), {
        message: 'AI_SERVICE_URL must be a valid http:// or https:// URL',
      }),
    AI_DAILY_QUOTA_MEMBER: z.coerce.number().int().min(1).default(20),
    OBSERVE_APP_KEY: z.string().optional(),
    OBSERVE_APP_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'production') {
      return;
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

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    // Only emit field names and reasons; never echo raw secret values.
    const formattedIssues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${formattedIssues}`);
  }

  return parsed.data;
}
