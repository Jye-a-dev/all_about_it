import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface AddCommandOptions {
  force?: boolean;
}

export function createAddCommand(): Command {
  return new Command('add')
    .description('Add a new layer or framework template to an existing project')
    .argument('<layer>', 'Target layer (e.g. client, server, ai, gateway)')
    .argument('[framework]', 'Framework slug from the active registry')
    .option('--force', 'Allow overwriting an existing non-empty layer directory', false)
    .action(
      async (
        layer: string,
        framework: string | undefined,
        options: AddCommandOptions,
        cmd: Command,
      ) => {
        const globals = cmd.optsWithGlobals<GlobalCliOptions>();
        const printer = createPrinter(globals);
        const config = resolveCliConfig({ apiUrl: globals.apiUrl });

        const payload = {
          command: 'add',
          status: 'ready',
          layer,
          framework: framework ?? null,
          force: Boolean(options.force),
          apiUrl: config.apiUrl,
        };

        if (globals.json) {
          printer.json(payload);
          return;
        }

        printer.info(
          `Add command ready for layer "${layer}"${framework ? ` (${framework})` : ''}.`,
        );
      },
    );
}
