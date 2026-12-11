import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearAuthSession,
  maskSecret,
  readAuthSession,
  writeAuthSession,
  type AuthSession,
} from '../src/core/auth-store.js';

describe('auth-store', () => {
  let tempHome: string;

  beforeEach(async () => {
    tempHome = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-auth-test-'));
  });

  afterEach(async () => {
    await rm(tempHome, { recursive: true, force: true });
  });

  it('writes, reads, and clears auth.json with 0o600 permissions on POSIX', async () => {
    const session: AuthSession = {
      accessToken: 'jwt_access_token_sample_123456',
      refreshToken: 'jwt_refresh_token_sample_654321',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      user: {
        id: 'user-uuid-1',
        username: 'octocat',
        role: 'MEMBER',
      },
    };

    const filePath = await writeAuthSession(session, tempHome);
    const loaded = await readAuthSession(tempHome);
    expect(loaded).toEqual(session);

    if (process.platform !== 'win32') {
      const fileStat = await stat(filePath);
      expect(fileStat.mode & 0o777).toBe(0o600);
    }

    await clearAuthSession(tempHome);
    const afterClear = await readAuthSession(tempHome);
    expect(afterClear).toBeNull();
  });

  it('masks secrets cleanly without exposing full token', () => {
    expect(maskSecret('')).toBe('***');
    expect(maskSecret('short')).toBe('***');
    const masked = maskSecret('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
    expect(masked).toBe('eyJh***VCJ9');
    expect(masked).not.toContain('UzI1NiIs');
  });
});
