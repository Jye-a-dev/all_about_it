import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  API_PREFIX: z.string().trim().min(1).default('api'),
  SWAGGER_PATH: z.string().trim().min(1).default('docs'),
  CORS_ORIGIN: z.string().trim().min(1).default('*'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('debug'),
  DATABASE_URL: z.string().trim().min(1).optional(),
  DIRECT_URL: z.string().trim().min(1).optional(),
  REDIS_URL: z
    .string()
    .trim()
    .min(1, 'REDIS_URL is required')
    .refine(
      (value) => {
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'redis:' || parsed.protocol === 'rediss:';
        } catch {
          return false;
        }
      },
      { message: 'REDIS_URL must be a valid redis:// or rediss:// connection string' },
    ),
  OBSERVE_APP_KEY: z.string().optional(),
  OBSERVE_APP_SECRET: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    const formattedErrors = JSON.stringify(flattened.fieldErrors, null, 2);
    throw new Error(`Invalid environment variables:\n${formattedErrors}`);
  }

  return parsed.data;
}
