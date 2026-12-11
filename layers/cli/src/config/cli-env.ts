import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export const DEFAULT_API_URL = 'http://localhost:3000';

const httpUrlSchema = z
  .string()
  .trim()
  .min(1, 'API URL must not be empty')
  .url('API URL must be a valid URL')
  .refine(
    (val) => {
      const protocol = new URL(val).protocol;
      return protocol === 'http:' || protocol === 'https:';
    },
    { message: 'API URL must use http or https protocol' },
  )
  .transform((val) => val.replace(/\/+$/, ''));

export const cliConfigSchema = z.object({
  apiUrl: httpUrlSchema,
  homeDir: z.string().trim().min(1, 'Home directory must not be empty'),
});

export type CliConfig = z.infer<typeof cliConfigSchema>;

export interface CliConfigFlags {
  apiUrl?: string;
  homeDir?: string;
  skipDotenv?: boolean;
}

let dotenvLoaded = false;

function ensureDotenvLoaded(): void {
  if (dotenvLoaded) return;
  dotenv.config({ quiet: true } as Parameters<typeof dotenv.config>[0]);
  dotenvLoaded = true;
}

/**
 * Resolves CLI runtime configuration with strict precedence:
 * 1. CLI flag (`--api-url`)
 * 2. Environment variable (`ALLABOUTIT_API_URL`)
 * 3. Default local Core API (`http://localhost:3000`)
 */
export function resolveCliConfig(flags: CliConfigFlags = {}): CliConfig {
  if (!flags.skipDotenv) {
    ensureDotenvLoaded();
  }

  const rawApiUrl =
    flags.apiUrl !== undefined
      ? flags.apiUrl
      : process.env.ALLABOUTIT_API_URL !== undefined && process.env.ALLABOUTIT_API_URL.trim() !== ''
        ? process.env.ALLABOUTIT_API_URL
        : DEFAULT_API_URL;

  const envHome = process.env.ALLABOUTIT_HOME?.trim();
  const rawHomeDir =
    flags.homeDir !== undefined && flags.homeDir.trim() !== ''
      ? flags.homeDir
      : envHome && envHome.length > 0
        ? envHome
        : path.join(os.homedir(), '.allaboutit');

  return cliConfigSchema.parse({
    apiUrl: rawApiUrl,
    homeDir: path.resolve(rawHomeDir),
  });
}
