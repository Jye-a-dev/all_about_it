import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertSafeTargetDir,
  computeSha256,
  IntegrityError,
  stripUpstreamGitMetadata,
  verifySha256Checksum,
} from '../src/core/integrity-guard.js';

describe('integrity-guard', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-guard-test-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('verifies matching SHA-256 checksum and throws on mismatch', () => {
    const payload = 'allaboutit-template-manifest';
    const digest = computeSha256(payload);

    expect(verifySha256Checksum(payload, digest)).toBe(true);
    expect(verifySha256Checksum(payload, `sha256:${digest.toUpperCase()}`)).toBe(true);

    const wrongDigest = '0'.repeat(64);
    expect(() => verifySha256Checksum(payload, wrongDigest)).toThrow(IntegrityError);
  });

  it('blocks overwriting non-empty directory unless --force is passed', async () => {
    const target = path.join(tempRoot, 'my-app');
    await mkdir(target, { recursive: true });
    await writeFile(path.join(target, 'README.md'), 'existing', 'utf8');

    await expect(assertSafeTargetDir(target)).rejects.toThrow(IntegrityError);
    await expect(assertSafeTargetDir(target, { force: true })).resolves.toBe(path.resolve(target));
  });

  it('blocks path traversal escaping baseDir', async () => {
    await expect(
      assertSafeTargetDir('../outside-dir', { baseDir: tempRoot }),
    ).rejects.toThrow(IntegrityError);
  });

  it('strips upstream .git metadata safely', async () => {
    const layerDir = path.join(tempRoot, 'client');
    await mkdir(path.join(layerDir, '.git'), { recursive: true });
    await writeFile(path.join(layerDir, '.git', 'HEAD'), 'ref: refs/heads/main\n', 'utf8');

    const removed = await stripUpstreamGitMetadata(layerDir);
    expect(removed).toBe(true);
    const removedAgain = await stripUpstreamGitMetadata(layerDir);
    expect(removedAgain).toBe(false);
  });
});
