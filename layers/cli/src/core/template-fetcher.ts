import { mkdtemp, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  assertSafeTargetDir,
  computeSha256,
  IntegrityError,
  stripUpstreamGitMetadata,
  verifySha256Checksum,
} from './integrity-guard.js';

export interface FetchTemplateOptions {
  repoUrl: string;
  targetDir: string;
  baseDir?: string;
  expectedSha256?: string;
  force?: boolean;
  fetchImpl?: typeof fetch;
}

export interface FetchTemplateResult {
  targetDir: string;
  archiveUrl: string;
  sha256: string;
  filesExtracted: number;
  strippedGit: boolean;
}

interface TarEntry {
  name: string;
  typeflag: string;
  content: Buffer;
}

const TAR_BLOCK_SIZE = 512;

export function resolveArchiveUrl(repoUrl: string): string {
  const trimmed = repoUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('.tar.gz') || trimmed.endsWith('.tgz')) {
    return trimmed;
  }
  const githubMatch = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i.exec(trimmed);
  if (githubMatch) {
    const owner = githubMatch[1];
    const repo = githubMatch[2];
    return `https://codeload.github.com/${owner}/${repo}/tar.gz/HEAD`;
  }
  return trimmed;
}

function readTarString(buf: Buffer, offset: number, length: number): string {
  const slice = buf.subarray(offset, offset + length);
  const zeroIdx = slice.indexOf(0);
  const end = zeroIdx === -1 ? slice.length : zeroIdx;
  return slice.subarray(0, end).toString('utf8');
}

function readTarOctal(buf: Buffer, offset: number, length: number): number {
  const raw = readTarString(buf, offset, length).trim();
  if (!raw) {
    return 0;
  }
  const parsed = Number.parseInt(raw, 8);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function parseTarBuffer(tarBuffer: Buffer): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;

  while (offset + TAR_BLOCK_SIZE <= tarBuffer.length) {
    const header = tarBuffer.subarray(offset, offset + TAR_BLOCK_SIZE);
    offset += TAR_BLOCK_SIZE;

    if (header.every((byte) => byte === 0)) {
      break;
    }

    const namePart = readTarString(header, 0, 100);
    const prefixPart = readTarString(header, 345, 155);
    const fullName = prefixPart ? `${prefixPart}/${namePart}` : namePart;
    const typeflag = readTarString(header, 156, 1) || '0';
    const size = readTarOctal(header, 124, 12);

    const content = Buffer.from(tarBuffer.subarray(offset, offset + size));
    const paddedSize = Math.ceil(size / TAR_BLOCK_SIZE) * TAR_BLOCK_SIZE;
    offset += paddedSize;

    // Skip PAX extended headers and global headers
    if (typeflag === 'x' || typeflag === 'g' || fullName === 'pax_global_header') {
      continue;
    }

    entries.push({
      name: fullName,
      typeflag,
      content,
    });
  }

  return entries;
}

function detectWrapperPrefix(entries: TarEntry[]): string | null {
  const meaningful = entries
    .map((e) => e.name.replace(/^\.\//, '').replace(/\/+$/, ''))
    .filter((name) => name.length > 0 && name !== '.');

  if (meaningful.length === 0) {
    return null;
  }

  const firstSegments = new Set(meaningful.map((name) => name.split('/')[0]));
  if (firstSegments.size !== 1) {
    return null;
  }

  const candidate = [...firstSegments][0];
  if (!candidate) {
    return null;
  }

  // Only strip if it looks like an archive wrapper folder (has children under it)
  const hasNested = meaningful.some((name) => name.includes('/'));
  return hasNested ? `${candidate}/` : null;
}

function sanitizeRelativeEntryPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!normalized || normalized === '.') {
    return '';
  }
  if (normalized.startsWith('/') || normalized.includes('\0')) {
    throw new IntegrityError(`Unsafe archive entry path: "${rawPath}"`);
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => seg === '..')) {
    throw new IntegrityError(`Archive entry contains path traversal: "${rawPath}"`);
  }
  return normalized;
}

async function copyDirectoryContents(srcDir: string, destDir: string): Promise<void> {
  await mkdir(destDir, { recursive: true });
  const items = await readdir(srcDir, { withFileTypes: true });
  for (const item of items) {
    const srcPath = path.join(srcDir, item.name);
    const destPath = path.join(destDir, item.name);
    if (item.isDirectory()) {
      await copyDirectoryContents(srcPath, destPath);
    } else if (item.isFile()) {
      await rename(srcPath, destPath).catch(async () => {
        const { copyFile } = await import('node:fs/promises');
        await copyFile(srcPath, destPath);
      });
    }
  }
}

export async function fetchAndExtractTemplate(
  options: FetchTemplateOptions,
): Promise<FetchTemplateResult> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const archiveUrl = resolveArchiveUrl(options.repoUrl);

  // Verify destination safety before downloading or writing anything
  const safeTargetDir = await assertSafeTargetDir(options.targetDir, {
    force: options.force,
    baseDir: options.baseDir,
  });

  const response = await fetchFn(archiveUrl, { method: 'GET' });
  if (!response.ok) {
    throw new Error(`Failed to download template from ${archiveUrl} (HTTP ${response.status})`);
  }

  const archiveBuffer = Buffer.from(await response.arrayBuffer());
  const actualSha256 = computeSha256(archiveBuffer);

  if (options.expectedSha256) {
    verifySha256Checksum(archiveBuffer, options.expectedSha256);
  }

  const stagingRoot = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-tpl-'));
  try {
    const extractDir = path.join(stagingRoot, 'extracted');
    await mkdir(extractDir, { recursive: true });

    const tarBuffer = gunzipSync(archiveBuffer);
    const entries = parseTarBuffer(tarBuffer);
    const wrapperPrefix = detectWrapperPrefix(entries);

    let filesExtracted = 0;

    for (const entry of entries) {
      let relativeName = entry.name.replace(/\\/g, '/').replace(/^\.\//, '');
      if (wrapperPrefix && relativeName.startsWith(wrapperPrefix)) {
        relativeName = relativeName.slice(wrapperPrefix.length);
      }

      const safeRelPath = sanitizeRelativeEntryPath(relativeName);
      if (!safeRelPath) {
        continue;
      }

      const destPath = path.resolve(extractDir, safeRelPath);
      const relCheck = path.relative(extractDir, destPath);
      if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
        throw new IntegrityError(`Archive entry escapes staging directory: "${entry.name}"`);
      }

      if (entry.typeflag === '5') {
        await mkdir(destPath, { recursive: true });
      } else if (entry.typeflag === '0' || entry.typeflag === '') {
        await mkdir(path.dirname(destPath), { recursive: true });
        await writeFile(destPath, entry.content);
        filesExtracted += 1;
      }
    }

    const strippedGit = await stripUpstreamGitMetadata(extractDir);

    // If --force and target exists, clear target only after checksum & extraction succeeded
    const targetExists = await stat(safeTargetDir)
      .then(() => true)
      .catch(() => false);
    if (targetExists && options.force) {
      await rm(safeTargetDir, { recursive: true, force: true });
    }

    await copyDirectoryContents(extractDir, safeTargetDir);

    return {
      targetDir: safeTargetDir,
      archiveUrl,
      sha256: actualSha256,
      filesExtracted,
      strippedGit,
    };
  } finally {
    await rm(stagingRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}
