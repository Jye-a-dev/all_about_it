import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeAdd } from '../src/commands/add.js';
import { executeInit } from '../src/commands/init.js';
import { writeAuthSession } from '../src/core/auth-store.js';
import { IntegrityError } from '../src/core/integrity-guard.js';
import { writeRegistryCache } from '../src/core/registry-cache.js';

function buildTarGz(files: Array<{ name: string; content: string }>): Buffer {
  const chunks: Buffer[] = [];
  for (const file of files) {
    const contentBuf = Buffer.from(file.content, 'utf8');
    const header = Buffer.alloc(512, 0);
    header.write(file.name, 0, Math.min(file.name.length, 100), 'utf8');
    header.write('0000644\0', 100, 8, 'utf8');
    header.write('0000000\0', 108, 8, 'utf8');
    header.write('0000000\0', 116, 8, 'utf8');
    header.write(`${contentBuf.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'utf8');
    header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136, 12, 'utf8');
    header.fill(0x20, 148, 156);
    header.write('0', 156, 1, 'utf8');
    header.write('ustar\0', 257, 6, 'utf8');
    header.write('00', 263, 2, 'utf8');

    let checksum = 0;
    for (let i = 0; i < 512; i += 1) {
      checksum += header[i]!;
    }
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'utf8');

    chunks.push(header, contentBuf);
    const rem = contentBuf.length % 512;
    if (rem !== 0) {
      chunks.push(Buffer.alloc(512 - rem, 0));
    }
  }
  chunks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(chunks));
}

describe('init and add integration', () => {
  let tempRoot: string;
  let tempHome: string;
  const origHome = process.env.ALLABOUTIT_HOME;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-initadd-ws-'));
    tempHome = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-initadd-home-'));
    process.env.ALLABOUTIT_HOME = tempHome;
  });

  afterEach(async () => {
    if (origHome !== undefined) {
      process.env.ALLABOUTIT_HOME = origHome;
    } else {
      delete process.env.ALLABOUTIT_HOME;
    }
    await rm(tempRoot, { recursive: true, force: true });
    await rm(tempHome, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('refuses non-empty target directory without --force and allows with --force', async () => {
    const projectDir = path.join(tempRoot, 'existing-app');
    await mkdir(projectDir, { recursive: true });
    await writeFile(path.join(projectDir, 'keep.txt'), 'hello', 'utf8');

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { stacks: [] } }), { status: 200 }),
    );
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await expect(
      executeInit(
        'existing-app',
        { git: false },
        { apiUrl: 'http://localhost:3000', json: true, yes: true },
        { cwd: tempRoot, fetchImpl: mockFetch },
      ),
    ).rejects.toThrow(IntegrityError);

    await executeInit(
      'existing-app',
      { force: true, git: false },
      { apiUrl: 'http://localhost:3000', json: true, yes: true },
      { cwd: tempRoot, fetchImpl: mockFetch },
    );

    expect(existsSync(path.join(projectDir, 'docker-compose.yml'))).toBe(true);
  });

  it('initializes offline from ~/.allaboutit/cache.json and adds ai layer afterwards', async () => {
    await writeRegistryCache(
      {
        etag: '"v1"',
        versionHash: 'v1',
        fetchedAt: '2026-01-01T00:00:00.000Z',
        registry: {
          stacks: [
            {
              slug: 'client-nextjs',
              layer: 'client',
              name: 'Next.js',
              repoUrl: 'https://github.com/example/client-tpl',
            },
            {
              slug: 'server-nestjs',
              layer: 'server',
              name: 'NestJS',
              repoUrl: 'https://github.com/example/server-tpl',
            },
            {
              slug: 'ai-fastapi',
              layer: 'ai',
              name: 'FastAPI AI',
              repoUrl: 'https://github.com/example/ai-tpl',
            },
          ],
        },
      },
      tempHome,
    );

    const clientArchive = buildTarGz([
      { name: 'client-tpl-main/AGENTS.md', content: 'Client NextJS guide\n' },
    ]);
    const serverArchive = buildTarGz([
      { name: 'server-tpl-main/AGENTS.md', content: 'Server NestJS guide\n' },
    ]);
    const aiArchive = buildTarGz([
      { name: 'ai-tpl-main/AGENTS.md', content: 'AI FastAPI guide\n' },
    ]);

    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/registry')) {
        throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
      }
      if (url.includes('client-tpl')) {
        return new Response(new Uint8Array(clientArchive), { status: 200 });
      }
      if (url.includes('server-tpl')) {
        return new Response(new Uint8Array(serverArchive), { status: 200 });
      }
      if (url.includes('ai-tpl')) {
        return new Response(new Uint8Array(aiArchive), { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    });

    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    await executeInit(
      'offline-app',
      { stack: 'client-nextjs,server-nestjs', scale: 'Solo', git: false },
      { apiUrl: 'http://localhost:3000', json: true, yes: true },
      { cwd: tempRoot, fetchImpl: mockFetch },
    );

    const appDir = path.join(tempRoot, 'offline-app');
    expect(existsSync(path.join(appDir, 'layers', 'client', 'AGENTS.md'))).toBe(true);
    expect(existsSync(path.join(appDir, 'layers', 'server', 'AGENTS.md'))).toBe(true);

    await executeAdd(
      'ai',
      'ai-fastapi',
      {},
      { apiUrl: 'http://localhost:3000', json: true, yes: true },
      { cwd: appDir, fetchImpl: mockFetch },
    );

    expect(existsSync(path.join(appDir, 'layers', 'ai', 'AGENTS.md'))).toBe(true);
    const caddy = await readFile(path.join(appDir, 'gateway', 'Caddyfile'), 'utf8');
    expect(caddy).toContain('handle /ai/*');
    const agents = await readFile(path.join(appDir, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('AI FastAPI guide');
  });

  it('initializes from a saved preset via GET /api/v1/presets/:id', async () => {
    await writeAuthSession(
      {
        accessToken: 'jwt_preset_token_12345',
        refreshToken: 'jwt_preset_refresh_12345',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        user: { id: 'u-1', username: 'member1', role: 'MEMBER' },
      },
      tempHome,
    );

    const clientArchive = buildTarGz([
      { name: 'client-tpl-main/AGENTS.md', content: 'Preset Client\n' },
    ]);

    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/presets/preset-uuid-1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'preset-uuid-1',
              scale: 'DAMH',
              selectedLayersJson: { client: 'client-nextjs' },
            },
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/v1/registry')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              versionHash: 'v-preset',
              stacks: [
                {
                  slug: 'client-nextjs',
                  layer: 'client',
                  name: 'Next.js',
                  repoUrl: 'https://github.com/example/client-tpl',
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('client-tpl')) {
        return new Response(new Uint8Array(clientArchive), { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    });

    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await executeInit(
      'preset-app',
      { preset: 'preset-uuid-1', git: false },
      { apiUrl: 'http://localhost:3000', json: true, yes: true },
      { cwd: tempRoot, fetchImpl: mockFetch },
    );

    const agents = await readFile(path.join(tempRoot, 'preset-app', 'AGENTS.md'), 'utf8');
    expect(agents).toContain('Preset Client');
    expect(agents).toContain('DAMH');
  });
});
