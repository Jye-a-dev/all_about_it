import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { maskSecret, readAuthSession } from '../core/auth-store.js';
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
}

export function createLoginCommand(): Command {
  return new Command('login')
    .description('Authenticate CLI session via GitHub Device Flow or token')
    .option('--token <jwt>', 'Authenticate directly with a JWT or OAuth token')
    .action(async (options: LoginCommandOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter(globals);
      const config = resolveCliConfig({ apiUrl: globals.apiUrl });
      const existing = await readAuthSession(config.homeDir);

      const payload = {
        command: 'login',
        status: 'ready',
        apiUrl: config.apiUrl,
        tokenProvided: Boolean(options.token),
        tokenPreview: options.token ? maskSecret(options.token) : null,
        authenticatedUser: existing?.user ?? null,
      };

      if (globals.json) {
        printer.json(payload);
        return;
      }

      printer.info(
        `Login command ready (endpoint: ${config.apiUrl}/api/v1/auth/github/device).`,
      );
      if (options.token) {
        printer.debug(`Token preview: ${maskSecret(options.token)}`);
      }
      if (existing) {
        printer.info(`Current session: ${existing.user.username} (${existing.user.role}).`);
      }
    });
}
