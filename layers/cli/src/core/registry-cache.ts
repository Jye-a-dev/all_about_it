import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

export const registryCacheEntrySchema = z.object({
  etag: z.string().nullable(),
  versionHash: z.string().nullable(),
  fetchedAt: z.string().min(1),
  registry: z.record(z.string(), z.unknown()),
});

export type RegistryCacheEntry = z.infer<typeof registryCacheEntrySchema>;

export type RegistryFetchSource = 'network' | 'cache-304' | 'offline-fallback';

export interface RegistryFetchResult {
  source: RegistryFetchSource;
  etag: string | null;
  versionHash: string | null;
  fetchedAt: string;
  registry: Record<string, unknown>;
}

export interface FetchRegistryOptions {
  apiUrl: string;
  homeDir: string;
  cacheDir?: string;
  force?: boolean;
  fetchImpl?: typeof fetch;
  onOfflineFallback?: (reason: string, entry: RegistryCacheEntry) => void;
}

const CACHE_FILE_NAME = 'cache.json';
const NETWORK_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
]);

export function getRegistryCachePath(homeDir: string): string {
  return path.join(homeDir, CACHE_FILE_NAME);
}

export async function readRegistryCache(homeDir: string): Promise<RegistryCacheEntry | null> {
  const filePath = getRegistryCachePath(homeDir);
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const validated = registryCacheEntrySchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export async function writeRegistryCache(
  entry: RegistryCacheEntry,
  homeDir: string,
): Promise<string> {
  const validated = registryCacheEntrySchema.parse(entry);
  await mkdir(homeDir, { recursive: true, mode: 0o700 });
  const filePath = getRegistryCachePath(homeDir);
  await writeFile(filePath, `${JSON.stringify(validated, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  await chmod(filePath, 0o600).catch(() => undefined);
  return filePath;
}

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const cause = (err as Error & { cause?: { code?: string } }).cause;
  const code = (err as NodeJS.ErrnoException).code ?? cause?.code;
  if (typeof code === 'string' && NETWORK_ERROR_CODES.has(code)) {
    return true;
  }
  return err.name === 'TypeError' || err.name === 'AbortError';
}

function unwrapRegistryPayload(payload: unknown): Record<string, unknown> {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Invalid registry response payload');
  }
  const obj = payload as Record<string, unknown>;
  if (obj.success === true && typeof obj.data === 'object' && obj.data !== null) {
    return obj.data as Record<string, unknown>;
  }
  return obj;
}

/**
 * Fetches GET /api/v1/registry with ETag conditional caching and offline fallback.
 */
export async function fetchRegistryWithCache(
  options: FetchRegistryOptions,
): Promise<RegistryFetchResult> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const targetCacheDir = options.cacheDir ?? options.homeDir;
  const cached = await readRegistryCache(targetCacheDir);
  const endpoint = `${options.apiUrl.replace(/\/+$/, '')}/api/v1/registry`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (!options.force && cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }

  let response: Response;
  try {
    response = await fetchFn(endpoint, { method: 'GET', headers });
  } catch (err: unknown) {
    if (cached && isNetworkFailure(err)) {
      const reason = err instanceof Error ? err.message : 'Network unreachable';
      options.onOfflineFallback?.(reason, cached);
      return {
        source: 'offline-fallback',
        ...cached,
      };
    }
    throw err;
  }

  if (response.status === 304 && cached) {
    return {
      source: 'cache-304',
      ...cached,
    };
  }

  if (!response.ok) {
    throw new Error(`Registry fetch failed with HTTP ${response.status}`);
  }

  const rawJson: unknown = await response.json();
  const registry = unwrapRegistryPayload(rawJson);
  const etagHeader = response.headers.get('etag');
  const versionHash =
    typeof registry.versionHash === 'string' ? registry.versionHash : cached?.versionHash ?? null;

  const nextEntry: RegistryCacheEntry = {
    etag: etagHeader ?? (versionHash ? `"${versionHash}"` : null),
    versionHash,
    fetchedAt: new Date().toISOString(),
    registry,
  };

  await writeRegistryCache(nextEntry, targetCacheDir);

  return {
    source: 'network',
    ...nextEntry,
  };
}
