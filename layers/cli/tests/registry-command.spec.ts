import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeRegistrySync } from '../src/commands/registry.js';
import { writeRegistryCache } from '../src/core/registry-cache.js';

describe('allaboutit registry sync', () => {
  let tempHome: string;
  let tempCache: string;
  const origHome = process.env.ALLABOUTIT_HOME;
  const origCache = process.env.ALLABOUTIT_CACHE_DIR;

  beforeEach(async () => {
    tempHome = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-regcmd-home-'));
    tempCache = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-regcmd-cache-'));
    process.env.ALLABOUTIT_HOME = tempHome;
    process.env.ALLABOUTIT_CACHE_DIR = tempCache;
  });

  afterEach(async () => {
    if (origHome !== undefined) process.env.ALLABOUTIT_HOME = origHome;
    else delete process.env.ALLABOUTIT_HOME;
    if (origCache !== undefined) process.env.ALLABOUTIT_CACHE_DIR = origCache;
    else delete process.env.ALLABOUTIT_CACHE_DIR;

    await rm(tempHome, { recursive: true, force: true });
    await rm(tempCache, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('bypasses ETag on --force and outputs 200 Updated JSON to stdout', async () => {
    await writeRegistryCache(
      {
        etag: '"old-etag"',
        versionHash: 'old-hash',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: { stacks: [] },
      },
      tempCache,
    );

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            versionHash: 'new-hash-123',
            stacks: [
              {
                slug: 'nextjs-16',
                layer: 'client',
                name: 'Next.js 16',
                repoUrl: 'https://github.com/org/next',
              },
            ],
            presets: [{ id: 'p-1' }],
          },
        }),
        { status: 200, headers: { ETag: '"new-etag"' } },
      ),
    );
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    const report = await executeRegistrySync(
      { force: true },
      { apiUrl: 'http://localhost', json: true },
      { fetchImpl: mockFetch },
    );

    const [, init] = mockFetch.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['If-None-Match']).toBeUndefined();
    expect(report.status).toBe('200 Updated');
    expect(report.stackCount).toBe(1);
    expect(report.presetCount).toBe(1);

    const out = JSON.parse(stdoutSpy.mock.calls.map((c) => String(c[0])).join('')) as {
      success: boolean;
      data: { status: string; offlineFallback: boolean };
    };
    expect(out.success).toBe(true);
    expect(out.data.status).toBe('200 Updated');
    expect(out.data.offlineFallback).toBe(false);
  });

  it('returns 304 Not Modified when ETag matches', async () => {
    await writeRegistryCache(
      {
        etag: '"etag-304"',
        versionHash: 'hash-304',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: {
          stacks: [
            {
              slug: 'nestjs-11',
              layer: 'server',
              name: 'NestJS 11',
              repoUrl: 'https://github.com/org/nest',
            },
          ],
        },
      },
      tempCache,
    );

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 304 }),
    );
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    const report = await executeRegistrySync(
      {},
      { apiUrl: 'http://localhost', json: true },
      { fetchImpl: mockFetch },
    );

    const [, init] = mockFetch.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['If-None-Match']).toBe('"etag-304"');
    expect(report.status).toBe('304 Not Modified');
    expect(report.stackCount).toBe(1);
  });

  it('logs warning to stderr and returns offlineFallback: true on network error with cache', async () => {
    await writeRegistryCache(
      {
        etag: '"etag-offline"',
        versionHash: 'hash-offline',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: { stacks: [] },
      },
      tempCache,
    );

    const networkErr = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(networkErr);
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const report = await executeRegistrySync(
      {},
      { apiUrl: 'http://localhost', json: true },
      { fetchImpl: mockFetch },
    );

    expect(report.offlineFallback).toBe(true);
    expect(stderrSpy.mock.calls.map((c) => String(c[0])).join('')).toContain('Registry unreachable');
    const out = JSON.parse(stdoutSpy.mock.calls.map((c) => String(c[0])).join('')) as {
      success: boolean;
      data: { offlineFallback: boolean };
    };
    expect(out.success).toBe(true);
    expect(out.data.offlineFallback).toBe(true);
  });
});
