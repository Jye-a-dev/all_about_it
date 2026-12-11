import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export const DEFAULT_API_URL = 'http://localhost';
export const DEFAULT_WEB_URL = 'http://localhost:5000';

const httpUrlSchema = z
  .string()
  .trim()
  .min(1, 'URL must not be empty')
  .url('URL must be a valid URL')
  .refine(
    (val) => {
      const protocol = new URL(val).protocol;
      return protocol === 'http:' || protocol === 'https:';
    },
    { message: 'URL must use http or https protocol' },
  )
  .transform((val) => val.replace(/\/+$/, ''));

export const cliConfigSchema = z.object({
  apiUrl: httpUrlSchema,
  webUrl: httpUrlSchema,
  homeDir: z.string().trim().min(1, 'Home directory must not be empty'),
  cacheDir: z.string().trim().min(1, 'Cache directory must not be empty'),
});

export type CliConfig = z.infer<typeof cliConfigSchema>;

export interface CliConfigFlags {
  apiUrl?: string;
  webUrl?: string;
  homeDir?: string;
  cacheDir?: string;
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
 * 2. Environment variables (`ALLABOUTIT_API_URL`, `ALLABOUTIT_WEB_URL`, `ALLABOUTIT_HOME`, `ALLABOUTIT_CACHE_DIR`)
 * 3. Defaults (`http://localhost`, `http://localhost:5000`, `~/.allaboutit`)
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

  const rawWebUrl =
    flags.webUrl !== undefined
      ? flags.webUrl
      : process.env.ALLABOUTIT_WEB_URL !== undefined && process.env.ALLABOUTIT_WEB_URL.trim() !== ''
        ? process.env.ALLABOUTIT_WEB_URL
        : DEFAULT_WEB_URL;

  const envHome = process.env.ALLABOUTIT_HOME?.trim();
  const rawHomeDir =
    flags.homeDir !== undefined && flags.homeDir.trim() !== ''
      ? flags.homeDir
      : envHome && envHome.length > 0
        ? envHome
        : path.join(os.homedir(), '.allaboutit');

  const resolvedHomeDir = path.resolve(rawHomeDir);

  const envCacheDir = process.env.ALLABOUTIT_CACHE_DIR?.trim();
  const rawCacheDir =
    flags.cacheDir !== undefined && flags.cacheDir.trim() !== ''
      ? flags.cacheDir
      : envCacheDir && envCacheDir.length > 0
        ? envCacheDir
        : resolvedHomeDir;

  return cliConfigSchema.parse({
    apiUrl: rawApiUrl,
    webUrl: rawWebUrl,
    homeDir: resolvedHomeDir,
    cacheDir: path.resolve(rawCacheDir),
  });
}
