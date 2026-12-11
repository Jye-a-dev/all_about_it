import { resolve } from 'node:path';
import { z } from 'zod';
import { fileExists, readJsonFile } from './fs.js';

export const localConfigSchema = z
  .object({
    appEnv: z.enum(['development', 'staging', 'production']).optional(),
    logLevel: z.enum(['debug', 'info', 'warn', 'error']).optional(),
    apiBaseUrl: z.string().url().optional(),
  })
  .strict();

export type LocalConfig = z.infer<typeof localConfigSchema>;

const DEFAULT_CONFIG_FILES = ['.commanderclirc.json', 'config.json'];

export interface LoadedConfigResult {
  config: LocalConfig;
  sourcePath: string | null;
}

export async function loadLocalConfig(explicitPath?: string): Promise<LoadedConfigResult> {
  if (explicitPath) {
    const resolved = resolve(process.cwd(), explicitPath);
    if (!(await fileExists(resolved))) {
      throw new Error(`Config file not found: ${resolved}`);
    }
    const raw = await readJsonFile(resolved);
    return {
      config: localConfigSchema.parse(raw),
      sourcePath: resolved,
    };
  }

  for (const filename of DEFAULT_CONFIG_FILES) {
    const candidate = resolve(process.cwd(), filename);
    if (await fileExists(candidate)) {
      const raw = await readJsonFile(candidate);
      return {
        config: localConfigSchema.parse(raw),
        sourcePath: candidate,
      };
    }
  }

  return { config: {}, sourcePath: null };
}
