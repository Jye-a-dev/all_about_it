import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

export const authUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  role: z.string().min(1),
});

export const authSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.string().min(1),
  user: authUserSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;

const AUTH_FILE_NAME = 'auth.json';
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

export function getAuthFilePath(homeDir: string): string {
  return path.join(homeDir, AUTH_FILE_NAME);
}

/**
 * Masks sensitive tokens before any log or status output.
 * Never print raw accessToken or refreshToken to stdout/stderr.
 */
export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '***';
  }
  if (trimmed.length <= 8) {
    return '***';
  }
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}

export async function readAuthSession(homeDir: string): Promise<AuthSession | null> {
  const filePath = getAuthFilePath(homeDir);
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const validated = authSessionSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    return null;
  }
}

/**
 * Persists authentication tokens with strict 0o700 directory and 0o600 file permissions.
 */
export async function writeAuthSession(session: AuthSession, homeDir: string): Promise<string> {
  const validated = authSessionSchema.parse(session);
  await mkdir(homeDir, { recursive: true, mode: DIR_MODE });
  await chmod(homeDir, DIR_MODE).catch(() => undefined);

  const filePath = getAuthFilePath(homeDir);
  const serialized = `${JSON.stringify(validated, null, 2)}\n`;
  await writeFile(filePath, serialized, { encoding: 'utf8', mode: FILE_MODE });
  await chmod(filePath, FILE_MODE);
  return filePath;
}

export async function clearAuthSession(homeDir: string): Promise<void> {
  const filePath = getAuthFilePath(homeDir);
  try {
    await rm(filePath, { force: true });
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }
}
