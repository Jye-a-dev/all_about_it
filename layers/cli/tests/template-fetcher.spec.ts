import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeSha256, IntegrityError } from '../src/core/integrity-guard.js';
import { fetchAndExtractTemplate } from '../src/core/template-fetcher.js';

function createTarGzArchive(files: Array<{ name: string; content: string }>): Buffer {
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

describe('template-fetcher', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-tpl-test-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('verifies SHA-256 checksum, strips wrapper folder and .git metadata, and extracts cleanly', async () => {
    const archive = createTarGzArchive([
      { name: 'nextjs-template-main/package.json', content: '{"name":"client-app"}\n' },
      { name: 'nextjs-template-main/AGENTS.md', content: '# Client Rules\n' },
      { name: 'nextjs-template-main/.git/HEAD', content: 'ref: refs/heads/main\n' },
    ]);
    const expectedSha256 = computeSha256(archive);

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(new Uint8Array(archive), { status: 200 }),
    );

    const targetDir = path.join(tempRoot, 'layers', 'client');
    const result = await fetchAndExtractTemplate({
      repoUrl: 'https://github.com/example/nextjs-template',
      targetDir,
      baseDir: tempRoot,
      expectedSha256,
      fetchImpl: mockFetch,
    });

    expect(mockFetch.mock.calls[0]?.[0]).toBe(
      'https://codeload.github.com/example/nextjs-template/tar.gz/HEAD',
    );
    expect(result.sha256).toBe(expectedSha256);
    expect(result.strippedGit).toBe(true);
    expect(existsSync(path.join(targetDir, '.git'))).toBe(false);
    expect(await readFile(path.join(targetDir, 'AGENTS.md'), 'utf8')).toBe('# Client Rules\n');
  });

  it('aborts on checksum mismatch before writing to target directory', async () => {
    const archive = createTarGzArchive([
      { name: 'repo-main/README.md', content: 'tampered content' },
    ]);

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(new Uint8Array(archive), { status: 200 }),
    );

    const targetDir = path.join(tempRoot, 'layers', 'server');
    await expect(
      fetchAndExtractTemplate({
        repoUrl: 'https://github.com/example/server-template',
        targetDir,
        baseDir: tempRoot,
        expectedSha256: '0'.repeat(64),
        fetchImpl: mockFetch,
      }),
    ).rejects.toThrow(IntegrityError);

    expect(existsSync(targetDir)).toBe(false);
  });
});
