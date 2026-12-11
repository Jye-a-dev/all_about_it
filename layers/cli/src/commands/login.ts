import { intro, note, outro, spinner } from '@clack/prompts';
import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { ApiClient, ApiClientError, computeExpiresAt } from '../core/api-client.js';
import {
  clearAuthSession,
  maskSecret,
  readAuthSession,
  writeAuthSession,
  type AuthSession,
} from '../core/auth-store.js';
import { createPrinter } from '../lib/printer.js';

export interface GlobalCliOptions {
  apiUrl?: string;
  json?: boolean;
  yes?: boolean;
  input?: boolean;
  verbose?: boolean;
  quiet?: boolean;
}

export interface LoginCommandOptions {
  token?: string;
  status?: boolean;
  logout?: boolean;
}

interface MeResponse {
  id: string;
  username: string;
  role: string;
}

interface DeviceStartResponse {
  device_code?: string;
  deviceCode?: string;
  user_code?: string;
  userCode?: string;
  verification_uri?: string;
  verificationUri?: string;
  expires_in?: number;
  expiresIn?: number;
  interval?: number;
}

interface AuthTokensPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn?: string;
  user: MeResponse;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatJsonSuccess(data: unknown): { success: true; data: unknown } {
  return { success: true, data };
}

export interface LoginExecutionDeps {
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export async function executeLogin(
  options: LoginCommandOptions,
  globals: GlobalCliOptions,
  deps: LoginExecutionDeps = {},
): Promise<void> {
  const printer = createPrinter(globals);
  const config = resolveCliConfig({ apiUrl: globals.apiUrl });
  const client = new ApiClient({
    apiUrl: config.apiUrl,
    homeDir: config.homeDir,
    fetchImpl: deps.fetchImpl,
  });

  if (options.logout) {
    await clearAuthSession(config.homeDir);
    if (globals.json) {
      printer.json(formatJsonSuccess({ loggedOut: true }));
      return;
    }
    printer.success('Logged out. Local session removed.');
    return;
  }

  if (options.status) {
    const existing = await readAuthSession(config.homeDir);
    const statusData = existing
      ? {
          authenticated: true,
          user: existing.user,
          expiresAt: existing.expiresAt,
          tokenPreview: maskSecret(existing.accessToken),
        }
      : { authenticated: false, user: null };

    if (globals.json) {
      printer.json(formatJsonSuccess(statusData));
      return;
    }

    if (!existing) {
      printer.info('Not authenticated. Run `allaboutit login` to sign in.');
      return;
    }
    printer.success(
      `Authenticated as ${existing.user.username} (${existing.user.role}) [token: ${maskSecret(existing.accessToken)}]`,
    );
    return;
  }

  if (options.token) {
    const token = options.token.trim();
    const user = await client.get<MeResponse>('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    const session: AuthSession = {
      accessToken: token,
      refreshToken: token,
      expiresAt: computeExpiresAt('7d'),
      user: { id: user.id, username: user.username, role: user.role },
    };
    await writeAuthSession(session, config.homeDir);

    if (globals.json) {
      printer.json(
        formatJsonSuccess({
          authenticated: true,
          mode: 'token',
          user: session.user,
          tokenPreview: maskSecret(session.accessToken),
        }),
      );
      return;
    }

    printer.success(
      `Authenticated as ${session.user.username} (${session.user.role}) [token: ${maskSecret(session.accessToken)}]`,
    );
    return;
  }

  const interactive = !globals.json && process.stdout.isTTY !== false && globals.input !== false;
  if (interactive) {
    intro('AllAboutIT GitHub Device Login');
  }

  const deviceData = await client.post<DeviceStartResponse>('/api/v1/auth/github/device');
  const deviceCode = deviceData.device_code ?? deviceData.deviceCode;
  const userCode = deviceData.user_code ?? deviceData.userCode;
  const verificationUri = deviceData.verification_uri ?? deviceData.verificationUri;
  const expiresIn = deviceData.expires_in ?? deviceData.expiresIn ?? 900;
  let intervalSec = deviceData.interval ?? 5;

  if (!deviceCode || !userCode || !verificationUri) {
    throw new ApiClientError('Invalid device flow response from server.', 502);
  }

  if (interactive) {
    note(`Open: ${verificationUri}\nCode: ${userCode}`, 'Authorize this device on GitHub');
  } else if (!globals.json) {
    printer.info(`Open ${verificationUri} and enter code: ${userCode}`);
  }

  const spin = interactive ? spinner() : null;
  spin?.start('Waiting for GitHub authorization...');

  const sleepFn = deps.sleepImpl ?? sleep;
  const deadline = Date.now() + expiresIn * 1000;

  while (Date.now() < deadline) {
    await sleepFn(intervalSec * 1000);

    try {
      const tokens = await client.post<AuthTokensPayload>('/api/v1/auth/github/device/poll', {
        device_code: deviceCode,
      });

      const session: AuthSession = {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: computeExpiresAt(tokens.expiresIn),
        user: {
          id: tokens.user.id,
          username: tokens.user.username,
          role: tokens.user.role,
        },
      };
      await writeAuthSession(session, config.homeDir);
      spin?.stop(`Authorized as ${session.user.username}`);

      if (globals.json) {
        printer.json(
          formatJsonSuccess({
            authenticated: true,
            mode: 'device_flow',
            user: session.user,
            tokenPreview: maskSecret(session.accessToken),
          }),
        );
        return;
      }

      if (interactive) {
        outro(
          `Logged in as ${session.user.username} (${session.user.role}) [token: ${maskSecret(session.accessToken)}]`,
        );
      } else {
        printer.success(
          `Logged in as ${session.user.username} (${session.user.role}) [token: ${maskSecret(session.accessToken)}]`,
        );
      }
      return;
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.statusCode === 400) {
        if (err.message.includes('slow_down')) {
          intervalSec += 5;
          continue;
        }
        if (err.message.includes('authorization_pending')) {
          continue;
        }
      }
      spin?.stop('Authorization failed');
      throw err;
    }
  }

  spin?.stop('Device code expired');
  throw new ApiClientError('GitHub device authorization timed out.', 401, 'DEVICE_EXPIRED');
}

export function createLoginCommand(): Command {
  return new Command('login')
    .description('Authenticate CLI session via GitHub Device Flow or token')
    .option('--token <jwt>', 'Authenticate directly with a JWT or OAuth token')
    .option('--status', 'Show current authentication status', false)
    .option('--logout', 'Clear local authentication session', false)
    .action(async (options: LoginCommandOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      await executeLogin(options, globals);
    });
}
