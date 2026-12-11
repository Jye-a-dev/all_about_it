import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isCancel } from '@clack/prompts';
import { Command, CommanderError } from 'commander';
import { ZodError } from 'zod';
import { createAddCommand } from './commands/add.js';
import { createDoctorCommand } from './commands/doctor.js';
import { createEnvCommand } from './commands/env-sync.js';
import { createInitCommand } from './commands/init.js';
import { createLoginCommand, type GlobalCliOptions } from './commands/login.js';
import { createRegistryCommand } from './commands/registry.js';
import { ApiClientError } from './core/api-client.js';
import { IntegrityError } from './core/integrity-guard.js';
import { createPrinter } from './lib/printer.js';

interface PackageJson {
  name?: string;
  version?: string;
  description?: string;
}

const REGISTERED_SUBCOMMANDS = new Set([
  'init',
  'login',
  'add',
  'env',
  'doctor',
  'registry',
  'help',
]);

export class PromptCancelledError extends Error {
  constructor(message = 'Operation cancelled by user.') {
    super(message);
    this.name = 'PromptCancelledError';
  }
}

export function assertNotCancelled<T>(value: T | symbol): T {
  if (isCancel(value)) {
    throw new PromptCancelledError();
  }
  return value;
}

function readPackageMeta(): PackageJson {
  const pkgUrl = new URL('../package.json', import.meta.url);
  const raw = readFileSync(pkgUrl, 'utf8');
  return JSON.parse(raw) as PackageJson;
}

function formatZodError(err: ZodError): string {
  return err.issues
    .map((issue) => {
      const issuePath = issue.path.length > 0 ? issue.path.join('.') : 'input';
      return `${issuePath}: ${issue.message}`;
    })
    .join('; ');
}

export function normalizeArgvForAlias(argv: string[]): string[] {
  const invokedPath = argv[1] ?? '';
  const invokedName = path.basename(invokedPath).replace(/\.(c|m)?js$/i, '').toLowerCase();
  if (invokedName !== 'create-allaboutit') {
    return argv;
  }

  const userArgs = argv.slice(2);
  const firstArg = userArgs[0];
  const isStandaloneMetaFlag =
    userArgs.length === 1 &&
    (firstArg === '--version' ||
      firstArg === '-v' ||
      firstArg === '--help' ||
      firstArg === '-h');

  if (isStandaloneMetaFlag || (firstArg !== undefined && REGISTERED_SUBCOMMANDS.has(firstArg))) {
    return argv;
  }

  return [argv[0] ?? process.execPath, invokedPath, 'init', ...userArgs];
}

export function buildCliProgram(): Command {
  const pkg = readPackageMeta();
  const program = new Command();

  program
    .name('allaboutit')
    .description(pkg.description ?? 'AllAboutIT CLI — Multi-layer architecture stitcher')
    .version(pkg.version ?? '0.0.1', '-v, --version', 'Output the version number')
    .option('--api-url <url>', 'Override AllAboutIT API / Edge Gateway base URL')
    .option('--json', 'Output structured JSON to stdout', false)
    .option('-y, --yes', 'Automatically confirm interactive prompts', false)
    .option('--no-input', 'Disable interactive prompts')
    .option('--verbose', 'Enable verbose debug output to stderr', false)
    .option('-q, --quiet', 'Suppress non-error output', false)
    .exitOverride()
    .showHelpAfterError('(add --help for additional information)');

  program.hook('preAction', (_thisCommand, actionCommand) => {
    const opts = actionCommand.optsWithGlobals<GlobalCliOptions>();
    if (opts.verbose && opts.quiet) {
      const printer = createPrinter({ verbose: true });
      printer.warn('Both --verbose and --quiet specified; errors and debug logs may still appear.');
    }
  });

  program.addCommand(createLoginCommand());
  program.addCommand(createInitCommand());
  program.addCommand(createAddCommand());
  program.addCommand(createDoctorCommand());
  program.addCommand(createEnvCommand());
  program.addCommand(createRegistryCommand());

  return program;
}

export async function run(argv: string[] = process.argv): Promise<void> {
  const program = buildCliProgram();
  const normalizedArgv = normalizeArgvForAlias(argv);
  const isJson = normalizedArgv.includes('--json');

  try {
    await program.parseAsync(normalizedArgv);
  } catch (err: unknown) {
    if (err instanceof CommanderError) {
      if (err.code === 'commander.helpDisplayed' || err.code === 'commander.version') {
        process.exitCode = 0;
        return;
      }
      process.exitCode = 2;
      return;
    }

    const printer = createPrinter({ json: isJson });
    const emitError = (msg: string, exitCode: number) => {
      if (isJson) {
        printer.json({ success: false, error: msg });
      } else {
        printer.error(msg);
      }
      process.exitCode = exitCode;
    };

    if (err instanceof PromptCancelledError) {
      if (isJson) {
        printer.json({ success: false, error: err.message });
      } else {
        printer.warn(err.message);
      }
      process.exitCode = 130;
      return;
    }

    if (err instanceof ZodError) {
      emitError(`Validation failed: ${formatZodError(err)}`, 2);
      return;
    }

    if (err instanceof ApiClientError) {
      emitError(`API error (${err.statusCode}): ${err.message}`, 1);
      return;
    }

    if (err instanceof IntegrityError) {
      emitError(`Integrity check failed: ${err.message}`, 1);
      return;
    }

    const message = err instanceof Error ? err.message : String(err);
    emitError(message, 1);
  }
}

process.on('SIGINT', () => {
  process.stderr.write('\nInterrupted (SIGINT).\n');
  process.exit(130);
});

const entryName = process.argv[1]
  ? path.basename(process.argv[1]).replace(/\.(c|m)?js$/i, '').toLowerCase()
  : '';
const isMainEntry =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('index.js') ||
    process.argv[1].endsWith('index.ts') ||
    entryName === 'allaboutit' ||
    entryName === 'create-allaboutit');

if (isMainEntry) {
  await run(process.argv);
}
