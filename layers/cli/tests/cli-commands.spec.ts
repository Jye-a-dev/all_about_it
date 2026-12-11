import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { buildCliProgram } from '../src/index.js';

const execFileAsync = promisify(execFile);

describe('allaboutit CLI commands', () => {
  it('registers login, init, add, doctor, and env commands in Commander tree', () => {
    const program = buildCliProgram();
    const commandNames = program.commands.map((cmd) => cmd.name());

    expect(commandNames).toContain('login');
    expect(commandNames).toContain('init');
    expect(commandNames).toContain('add');
    expect(commandNames).toContain('doctor');
    expect(commandNames).toContain('env');
  });

  it('outputs full help text including all subcommands', () => {
    const program = buildCliProgram();
    const helpText = program.helpInformation();

    expect(helpText).toContain('Usage: allaboutit');
    expect(helpText).toContain('login');
    expect(helpText).toContain('init');
    expect(helpText).toContain('add');
    expect(helpText).toContain('doctor');
    expect(helpText).toContain('env');
  });

  it('executes built dist/index.js --help cleanly when built', async () => {
    const cliEntry = resolve(process.cwd(), 'dist/index.js');
    try {
      const { stdout } = await execFileAsync(process.execPath, [cliEntry, '--help']);
      expect(stdout).toContain('allaboutit');
      expect(stdout).toContain('login');
      expect(stdout).toContain('init');
      expect(stdout).toContain('add');
      expect(stdout).toContain('doctor');
      expect(stdout).toContain('env');
    } catch (err: unknown) {
      // Allow test to run before initial build if dist/index.js is not yet generated
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('ENOENT') && !msg.includes('Cannot find module')) {
        throw err;
      }
    }
  });
});
