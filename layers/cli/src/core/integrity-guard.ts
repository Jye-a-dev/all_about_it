import { createHash, timingSafeEqual } from 'node:crypto';
import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

export class IntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IntegrityError';
  }
}

export interface SafeTargetDirOptions {
  force?: boolean;
  baseDir?: string;
}

export function computeSha256(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function verifySha256Checksum(content: Buffer | string, expectedHash: string): boolean {
  const normalizedExpected = expectedHash.trim().replace(/^sha256:/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedExpected)) {
    throw new IntegrityError('Invalid SHA-256 checksum format');
  }

  const actualHex = computeSha256(content);
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(normalizedExpected, 'hex');

  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    throw new IntegrityError(
      `Checksum mismatch: expected ${normalizedExpected.slice(0, 12)}..., got ${actualHex.slice(0, 12)}...`,
    );
  }
  return true;
}

function hasRawTraversalSegments(rawPath: string): boolean {
  const segments = rawPath.split(/[\\/]+/);
  return segments.includes('..');
}

/**
 * Prevents path traversal and accidental overwrite of non-empty target directories.
 */
export async function assertSafeTargetDir(
  targetDir: string,
  options: SafeTargetDirOptions = {},
): Promise<string> {
  if (!targetDir || targetDir.trim().length === 0) {
    throw new IntegrityError('Target directory path must not be empty');
  }
  if (targetDir.includes('\0')) {
    throw new IntegrityError('Target directory path contains invalid null byte');
  }

  const baseDir = path.resolve(options.baseDir ?? process.cwd());
  const resolvedTarget = path.resolve(baseDir, targetDir);

  if (options.baseDir !== undefined || hasRawTraversalSegments(targetDir)) {
    const relative = path.relative(baseDir, resolvedTarget);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new IntegrityError(
        `Unsafe target path "${targetDir}": escapes allowed base directory`,
      );
    }
  }

  try {
    const info = await stat(resolvedTarget);
    if (!info.isDirectory()) {
      throw new IntegrityError(`Target path "${targetDir}" exists and is not a directory`);
    }
    const entries = await readdir(resolvedTarget);
    if (entries.length > 0 && !options.force) {
      throw new IntegrityError(
        `Target directory "${targetDir}" is not empty. Pass --force to overwrite.`,
      );
    }
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }

  return resolvedTarget;
}

/**
 * Removes upstream .git metadata from a cloned template layer before fresh git init.
 */
export async function stripUpstreamGitMetadata(layerDir: string): Promise<boolean> {
  const resolvedLayerDir = path.resolve(layerDir);
  const gitDir = path.join(resolvedLayerDir, '.git');
  try {
    await stat(gitDir);
    await rm(gitDir, { recursive: true, force: true });
    return true;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw err;
  }
}
