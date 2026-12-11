import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchRegistryWithCache,
  readRegistryCache,
  writeRegistryCache,
} from '../src/core/registry-cache.js';

describe('registry-cache', () => {
  let tempHome: string;

  beforeEach(async () => {
    tempHome = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-cache-test-'));
  });

  afterEach(async () => {
    await rm(tempHome, { recursive: true, force: true });
  });

  it('stores ETag and registry payload on 200 OK', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { versionHash: 'v1-hash', stacks: [{ slug: 'nextjs' }] },
        }),
        {
          status: 200,
          headers: { ETag: '"etag-v1"' },
        },
      ),
    );

    const result = await fetchRegistryWithCache({
      apiUrl: 'http://localhost',
      homeDir: tempHome,
      fetchImpl: mockFetch,
    });

    expect(result.source).toBe('network');
    expect(result.etag).toBe('"etag-v1"');
    expect(result.versionHash).toBe('v1-hash');

    const cached = await readRegistryCache(tempHome);
    expect(cached?.etag).toBe('"etag-v1"');
  });

  it('sends If-None-Match and reuses cache on 304 Not Modified', async () => {
    await writeRegistryCache(
      {
        etag: '"etag-cached"',
        versionHash: 'cached-hash',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: { stacks: [{ slug: 'nestjs' }] },
      },
      tempHome,
    );

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 304 }),
    );

    const result = await fetchRegistryWithCache({
      apiUrl: 'http://localhost',
      homeDir: tempHome,
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['If-None-Match']).toBe('"etag-cached"');
    expect(result.source).toBe('cache-304');
    expect(result.registry).toEqual({ stacks: [{ slug: 'nestjs' }] });
  });

  it('falls back to offline cache when fetch throws a network error', async () => {
    await writeRegistryCache(
      {
        etag: '"etag-offline"',
        versionHash: 'offline-hash',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: { stacks: [{ slug: 'fastapi' }] },
      },
      tempHome,
    );

    const networkErr = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(networkErr);
    const onOfflineFallback = vi.fn();

    const result = await fetchRegistryWithCache({
      apiUrl: 'http://localhost',
      homeDir: tempHome,
      fetchImpl: mockFetch,
      onOfflineFallback,
    });

    expect(result.source).toBe('offline-fallback');
    expect(result.registry).toEqual({ stacks: [{ slug: 'fastapi' }] });
    expect(onOfflineFallback).toHaveBeenCalledTimes(1);
  });
});
