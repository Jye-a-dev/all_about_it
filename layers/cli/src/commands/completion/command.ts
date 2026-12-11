import { Command } from 'commander';
import { createPrinter } from '../../lib/printer.js';
import type { GlobalCliOptions } from '../example/command.js';
import { completionShellSchema } from './schemas.js';
import { generateCompletionScript } from './services.js';

export function createCompletionCommand(): Command {
  return new Command('completion')
    .description('Generate shell completion script (bash, zsh, fish, powershell)')
    .argument('<shell>', 'Target shell: bash | zsh | fish | powershell')
    .action(async (shellArg: string, _opts: Record<string, unknown>, cmd: Command) => {
      const globalOpts = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter({
        json: globalOpts.json,
        quiet: globalOpts.quiet,
        verbose: globalOpts.verbose,
      });

      const shell = completionShellSchema.parse(shellArg.toLowerCase());
      const script = generateCompletionScript(shell);

      if (globalOpts.json) {
        printer.json({ shell, script });
        return;
      }

      printer.data(script.trimEnd());
    });
}
