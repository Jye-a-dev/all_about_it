import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export function createEnvCommand(): Command {
  const envCmd = new Command('env').description('Manage environment files across project layers');

  envCmd
    .command('sync')
    .description('Synchronize .env templates across stitched layers')
    .action(async (_options: Record<string, unknown>, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter(globals);
      const config = resolveCliConfig({ apiUrl: globals.apiUrl });

      const payload = {
        command: 'env sync',
        status: 'stub',
        apiUrl: config.apiUrl,
      };

      if (globals.json) {
        printer.json(payload);
        return;
      }

      printer.info('Env sync stub ready (scheduled for v_0.0.2).');
    });

  return envCmd;
}
