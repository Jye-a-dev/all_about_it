import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeLogin } from '../src/commands/login.js';
import { getAuthFilePath, readAuthSession } from '../src/core/auth-store.js';

describe('allaboutit login', () => {
  let tempHome: string;
  const origHome = process.env.ALLABOUTIT_HOME;

  beforeEach(async () => {
    tempHome = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-login-test-'));
    process.env.ALLABOUTIT_HOME = tempHome;
  });

  afterEach(async () => {
    if (origHome !== undefined) {
      process.env.ALLABOUTIT_HOME = origHome;
    } else {
      delete process.env.ALLABOUTIT_HOME;
    }
    await rm(tempHome, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('authenticates via --token <jwt> against GET /api/v1/auth/me and writes 0o600 auth.json', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: 'u-1', username: 'octocat', role: 'MEMBER' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await executeLogin(
      { token: 'jwt_sample_token_1234567890' },
      { apiUrl: 'http://localhost:3000', json: true },
      { fetchImpl: mockFetch },
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0]!;
    expect(url).toBe('http://localhost:3000/api/v1/auth/me');
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer jwt_sample_token_1234567890',
    );

    const saved = await readAuthSession(tempHome);
    expect(saved?.user).toEqual({ id: 'u-1', username: 'octocat', role: 'MEMBER' });

    if (process.platform !== 'win32') {
      const fileStat = await stat(getAuthFilePath(tempHome));
      expect(fileStat.mode & 0o777).toBe(0o600);
    }

    const out = stdoutSpy.mock.calls.map((c) => String(c[0])).join('');
    const parsed = JSON.parse(out) as { success: boolean; data: { authenticated: boolean } };
    expect(parsed.success).toBe(true);
    expect(parsed.data.authenticated).toBe(true);
    expect(out).not.toContain('jwt_sample_token_1234567890');
  });

  it('completes GitHub Device Flow polling from authorization_pending to success', async () => {
    let pollCount = 0;
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/github/device')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              device_code: 'dev_code_secret_xyz',
              user_code: 'ABCD-1234',
              verification_uri: 'https://github.com/login/device',
              expires_in: 900,
              interval: 1,
            },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/api/v1/auth/github/device/poll')) {
        pollCount += 1;
        if (pollCount === 1) {
          return new Response(
            JSON.stringify({ success: false, statusCode: 400, message: 'authorization_pending' }),
            { status: 400 },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'access_tok_device_flow_999',
              refreshToken: 'refresh_tok_device_flow_999',
              expiresIn: '7d',
              user: { id: 'u-2', username: 'devuser', role: 'CONTRIBUTOR' },
            },
          }),
          { status: 200 },
        );
      }

      return new Response('Not found', { status: 404 });
    });

    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await executeLogin(
      {},
      { apiUrl: 'http://localhost:3000', json: true, input: false },
      { fetchImpl: mockFetch, sleepImpl: async () => undefined },
    );

    expect(pollCount).toBe(2);
    const saved = await readAuthSession(tempHome);
    expect(saved?.user.username).toBe('devuser');
    expect(saved?.accessToken).toBe('access_tok_device_flow_999');

    const out = stdoutSpy.mock.calls.map((c) => String(c[0])).join('');
    expect(out).not.toContain('dev_code_secret_xyz');
    expect(out).not.toContain('access_tok_device_flow_999');
  });

  it('supports --status and --logout flags cleanly', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: 'u-3', username: 'statususer', role: 'ADMIN' },
        }),
        { status: 200 },
      ),
    );
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await executeLogin(
      { token: 'tok_status_check_12345' },
      { apiUrl: 'http://localhost:3000', json: true },
      { fetchImpl: mockFetch },
    );

    stdoutSpy.mockClear();
    await executeLogin({ status: true }, { apiUrl: 'http://localhost:3000', json: true });
    const statusOut = JSON.parse(stdoutSpy.mock.calls.map((c) => String(c[0])).join('')) as {
      success: boolean;
      data: { authenticated: boolean; user: { username: string } };
    };
    expect(statusOut.data.authenticated).toBe(true);
    expect(statusOut.data.user.username).toBe('statususer');

    stdoutSpy.mockClear();
    await executeLogin({ logout: true }, { apiUrl: 'http://localhost:3000', json: true });
    const logoutOut = JSON.parse(stdoutSpy.mock.calls.map((c) => String(c[0])).join('')) as {
      success: boolean;
      data: { loggedOut: boolean };
    };
    expect(logoutOut.data.loggedOut).toBe(true);
    expect(await readAuthSession(tempHome)).toBeNull();
  });
});
