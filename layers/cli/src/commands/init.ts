import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { fetchRegistryWithCache } from '../core/registry-cache.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface InitCommandOptions {
  preset?: string;
  scale?: string;
  force?: boolean;
}

export function createInitCommand(): Command {
  return new Command('init')
    .description('Initialize and stitch a multi-layer AllAboutIT project')
    .argument('[project-name]', 'Target project directory name')
    .option('--preset <id>', 'Initialize from a saved architecture preset UUID')
    .option('--scale <scale>', 'Target project scale (MVP, GROWTH, ENTERPRISE)')
    .option('--force', 'Allow writing into a non-empty target directory', false)
    .action(async (projectName: string | undefined, options: InitCommandOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter(globals);
      const config = resolveCliConfig({ apiUrl: globals.apiUrl });

      const registryResult = await fetchRegistryWithCache({
        apiUrl: config.apiUrl,
        homeDir: config.homeDir,
        onOfflineFallback: (reason) => {
          printer.warn(`Offline mode (${reason}); using cached registry.`);
        },
      }).catch(() => null);

      const payload = {
        command: 'init',
        status: 'ready',
        projectName: projectName ?? null,
        preset: options.preset ?? null,
        scale: options.scale ?? null,
        force: Boolean(options.force),
        registrySource: registryResult?.source ?? 'unavailable',
      };

      if (globals.json) {
        printer.json(payload);
        return;
      }

      printer.info(
        `Init command ready${projectName ? ` for "${projectName}"` : ''} (registry: ${payload.registrySource}).`,
      );
    });
}
