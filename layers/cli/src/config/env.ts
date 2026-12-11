import dotenv from 'dotenv';
import { z } from 'zod';
import { loadLocalConfig } from '../lib/config-loader.js';

export const appConfigSchema = z.object({
  appEnv: z.enum(['development', 'staging', 'production']).default('development'),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  apiBaseUrl: z.string().url().default('http://localhost:3000/api'),
});

export type AppConfig = z.infer<typeof appConfigSchema>;

export interface LoadAppConfigOptions {
  configPath?: string;
  cliOverrides?: Partial<AppConfig>;
}

let envLoaded = false;

function ensureDotenvLoaded(): void {
  if (envLoaded) return;
  dotenv.config({ quiet: true } as Parameters<typeof dotenv.config>[0]);
  envLoaded = true;
}

/**
 * Resolves application configuration with precedence:
 * CLI Flags > OS Env / .env > local .commanderclirc.json / config.json > defaults
 */
export async function loadAppConfig(options: LoadAppConfigOptions = {}): Promise<AppConfig> {
  ensureDotenvLoaded();

  const { config: localConfig } = await loadLocalConfig(options.configPath);

  const merged = {
    appEnv: options.cliOverrides?.appEnv ?? process.env.APP_ENV ?? localConfig.appEnv,
    logLevel: options.cliOverrides?.logLevel ?? process.env.LOG_LEVEL ?? localConfig.logLevel,
    apiBaseUrl:
      options.cliOverrides?.apiBaseUrl ?? process.env.API_BASE_URL ?? localConfig.apiBaseUrl,
  };

  return appConfigSchema.parse(merged);
}
