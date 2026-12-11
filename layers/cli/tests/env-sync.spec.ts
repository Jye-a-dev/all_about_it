import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeEnvSync } from '../src/commands/env-sync.js';

describe('allaboutit env sync', () => {
  let tempDir: string;
  const origExitCode = process.exitCode;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-envsync-test-'));
    process.exitCode = undefined;
  });

  afterEach(async () => {
    process.exitCode = origExitCode;
    await rm(tempDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('preserves existing secrets, fixes reserved/wrong ports, and wires CORS_ALLOWED_ORIGINS', async () => {
    await mkdir(path.join(tempDir, 'layers', 'client'), { recursive: true });
    await mkdir(path.join(tempDir, 'layers', 'server'), { recursive: true });

    await writeFile(
      path.join(tempDir, '.env.example'),
      [
        'CL_USER_PORT=5000',
        'SERVER_PORT=3000',
        'POSTGRES_PORT=5432',
        'REDIS_PORT=6379',
        'CORS_ALLOWED_ORIGINS=',
        'JWT_SECRET=',
      ].join('\n'),
      'utf8',
    );
    await writeFile(
      path.join(tempDir, '.env'),
      [
        'CL_USER_PORT=7000',
        'SERVER_PORT=8000',
        'POSTGRES_PORT=5432',
        'REDIS_PORT=6379',
        'CORS_ALLOWED_ORIGINS=',
        'JWT_SECRET=super_real_production_secret_1234',
      ].join('\n'),
      'utf8',
    );

    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const report = await executeEnvSync({ dir: tempDir }, { json: true });

    expect(report.activeLayers).toEqual(['client', 'server']);
    const syncedContent = await readFile(path.join(tempDir, '.env'), 'utf8');
    expect(syncedContent).toContain('CL_USER_PORT=5000');
    expect(syncedContent).toContain('SERVER_PORT=3000');
    expect(syncedContent).toContain('CORS_ALLOWED_ORIGINS=http://localhost,http://localhost:5000');
    expect(syncedContent).toContain('JWT_SECRET=super_real_production_secret_1234');
  });

  it('supports --dry-run without writing files and masks sensitive values', async () => {
    await writeFile(
      path.join(tempDir, '.env.example'),
      'SERVER_PORT=3000\nJWT_SECRET=change_me_secret_value\n',
      'utf8',
    );

    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const report = await executeEnvSync({ dir: tempDir, dryRun: true }, { json: true });

    expect(existsSync(path.join(tempDir, '.env'))).toBe(false);
    expect(report.mode).toBe('dry-run');
    const out = stdoutSpy.mock.calls.map((c) => String(c[0])).join('');
    expect(out).not.toContain('change_me_secret_value');
    expect(out).toContain('chan***alue');
  });

  it('fails with exit code 1 in --check mode on missing keys or port mismatch, and passes when valid', async () => {
    await writeFile(
      path.join(tempDir, '.env.example'),
      'SERVER_PORT=3000\nREDIS_PORT=6379\n',
      'utf8',
    );
    await writeFile(path.join(tempDir, '.env'), 'SERVER_PORT=9000\n', 'utf8');

    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const failReport = await executeEnvSync({ dir: tempDir, check: true }, { json: true });
    expect(failReport.issues.length).toBeGreaterThanOrEqual(2);
    expect(process.exitCode).toBe(1);

    process.exitCode = undefined;
    await writeFile(path.join(tempDir, '.env'), 'SERVER_PORT=3000\nREDIS_PORT=6379\n', 'utf8');
    const passReport = await executeEnvSync({ dir: tempDir, check: true }, { json: true });
    expect(passReport.issues).toHaveLength(0);
    expect(process.exitCode).toBeUndefined();
  });
});
