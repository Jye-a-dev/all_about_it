import { Command } from 'commander';
import { loadAppConfig } from '../../config/env.js';
import { createPrinter } from '../../lib/printer.js';
import { confirmAction } from '../../lib/prompt.js';
import { exampleOptionsSchema } from './schemas.js';
import { runExampleService } from './services.js';

export interface GlobalCliOptions {
  json?: boolean;
  yes?: boolean;
  input?: boolean;
  verbose?: boolean;
  quiet?: boolean;
  config?: string;
}

export function createExampleCommand(): Command {
  return new Command('example')
    .description('Run an example command demonstrating schema validation and structured output')
    .argument('[target]', 'Target resource name', 'world')
    .option('-c, --count <number>', 'Number of items to generate (1-100)', '1')
    .option('--dry-run', 'Simulate execution without side effects', false)
    .action(async (target: string, rawOpts: Record<string, unknown>, cmd: Command) => {
      const globalOpts = cmd.optsWithGlobals<GlobalCliOptions>();
      const noInput = globalOpts.input === false;
      const printer = createPrinter({
        json: globalOpts.json,
        quiet: globalOpts.quiet,
        verbose: globalOpts.verbose,
      });

      const parsed = exampleOptionsSchema.parse({
        target,
        count: rawOpts.count,
        dryRun: rawOpts.dryRun,
      });

      const config = await loadAppConfig({
        configPath: globalOpts.config,
      });

      if (!parsed.dryRun && !globalOpts.json && !globalOpts.yes && !noInput) {
        const confirmed = await confirmAction(`Proceed with target "${parsed.target}"?`, {
          yes: globalOpts.yes,
          noInput,
        });
        if (!confirmed) {
          printer.warn('Operation cancelled by user.');
          return;
        }
      }

      const result = await runExampleService(parsed, config, printer);

      if (globalOpts.json) {
        printer.json(result);
        return;
      }

      printer.success(
        `Processed ${result.count} item(s) for "${result.target}" [${result.appEnv}]`,
      );
      for (const item of result.items) {
        printer.info(`  - ${item}`);
      }
    });
}
