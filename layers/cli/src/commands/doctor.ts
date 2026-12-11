import path from 'node:path';
import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { runDoctorAudit } from '../core/security-auditor.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface DoctorCommandOptions {
  dir?: string;
  fix?: boolean;
  strict?: boolean;
}

export function createDoctorCommand(): Command {
  return new Command('doctor')
    .description('Audit workspace for hardcoded ports, leaked secrets, XSS risks, and infra hardening')
    .option('--dir <path>', 'Target workspace directory to audit', '.')
    .option('--fix', 'Automatically fix eligible issues (nested .git, auth.json mode)', false)
    .option('--strict', 'Treat warnings as failures (exit code 1)', false)
    .action(async (options: DoctorCommandOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      const printer = createPrinter(globals);
      const config = resolveCliConfig({ apiUrl: globals.apiUrl });
      const targetDir = path.resolve(options.dir ?? '.');

      const report = await runDoctorAudit({
        projectDir: targetDir,
        homeDir: config.homeDir,
        fix: Boolean(options.fix),
      });

      const hasFailure =
        report.summary.errors > 0 || (Boolean(options.strict) && report.summary.warnings > 0);

      if (globals.json) {
        printer.json({
          success: !hasFailure,
          data: report,
          ...(hasFailure
            ? {
                error: `Audit failed with ${report.summary.errors} error(s) and ${report.summary.warnings} warning(s).`,
              }
            : {}),
        });
        if (hasFailure) {
          process.exitCode = 1;
        }
        return;
      }

      if (report.appliedFixes.length > 0) {
        for (const fixMsg of report.appliedFixes) {
          printer.success(`[fix] ${fixMsg}`);
        }
      }

      for (const finding of report.findings) {
        const loc = finding.file
          ? finding.line
            ? ` (${finding.file}:${finding.line})`
            : ` (${finding.file})`
          : '';
        const text = `[${finding.category}] ${finding.message}${loc}`;
        if (finding.severity === 'error') {
          printer.error(text);
        } else if (finding.severity === 'warn') {
          printer.warn(text);
        } else {
          printer.success(text);
        }
      }

      printer.info(
        `Summary: ${report.summary.errors} error(s), ${report.summary.warnings} warning(s), ${report.summary.passed} passed.`,
      );

      if (hasFailure) {
        process.exitCode = 1;
      }
    });
}
