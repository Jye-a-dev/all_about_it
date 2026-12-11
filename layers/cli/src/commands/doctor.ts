import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export function createDoctorCommand(): Command {
  return new Command('doctor')
    .description('Audit workspace for hardcoded ports, leaked secrets, and missing governance')
    .action(async (_options: Record<string, unknown>, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter(globals);
      const config = resolveCliConfig({ apiUrl: globals.apiUrl });

      const payload = {
        command: 'doctor',
        status: 'stub',
        apiUrl: config.apiUrl,
      };

      if (globals.json) {
        printer.json(payload);
        return;
      }

      printer.info('Doctor audit stub ready (scheduled for T-020).');
    });
}
