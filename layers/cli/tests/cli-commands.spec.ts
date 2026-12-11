import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { buildCliProgram, normalizeArgvForAlias } from '../src/index.js';

const execFileAsync = promisify(execFile);

describe('allaboutit CLI commands', () => {
  it('registers login, init, add, doctor, env, and registry commands in Commander tree', () => {
    const program = buildCliProgram();
    const commandNames = program.commands.map((cmd) => cmd.name());

    expect(commandNames).toContain('login');
    expect(commandNames).toContain('init');
    expect(commandNames).toContain('add');
    expect(commandNames).toContain('doctor');
    expect(commandNames).toContain('env');
    expect(commandNames).toContain('registry');
  });

  it('supports -v / --version flag on program', () => {
    const program = buildCliProgram();
    const helpText = program.helpInformation();

    expect(helpText).toContain('-v, --version');
    expect(helpText).toContain('--verbose');
    expect(helpText).toContain('registry');
  });

  it('auto-routes create-allaboutit invocations to init unless explicit subcommand or standalone -v/-h', () => {
    expect(
      normalizeArgvForAlias(['node', '/usr/local/bin/create-allaboutit', 'my-app', '--yes']),
    ).toEqual(['node', '/usr/local/bin/create-allaboutit', 'init', 'my-app', '--yes']);

    expect(
      normalizeArgvForAlias(['node', 'C:\\bin\\create-allaboutit.js', '--preset', 'uuid-1']),
    ).toEqual(['node', 'C:\\bin\\create-allaboutit.js', 'init', '--preset', 'uuid-1']);

    expect(normalizeArgvForAlias(['node', '/usr/local/bin/create-allaboutit'])).toEqual([
      'node',
      '/usr/local/bin/create-allaboutit',
      'init',
    ]);

    expect(normalizeArgvForAlias(['node', '/usr/local/bin/create-allaboutit', '-v'])).toEqual([
      'node',
      '/usr/local/bin/create-allaboutit',
      '-v',
    ]);

    expect(normalizeArgvForAlias(['node', '/usr/local/bin/create-allaboutit', 'doctor'])).toEqual([
      'node',
      '/usr/local/bin/create-allaboutit',
      'doctor',
    ]);

    expect(normalizeArgvForAlias(['node', '/usr/local/bin/allaboutit', 'my-app'])).toEqual([
      'node',
      '/usr/local/bin/allaboutit',
      'my-app',
    ]);
  });

  it('executes built dist/index.js --help and -v cleanly when built', async () => {
    const cliEntry = resolve(process.cwd(), 'dist/index.js');
    try {
      const { stdout } = await execFileAsync(process.execPath, [cliEntry, '--help']);
      expect(stdout).toContain('allaboutit');
      expect(stdout).toContain('login');
      expect(stdout).toContain('init');
      expect(stdout).toContain('add');
      expect(stdout).toContain('doctor');
      expect(stdout).toContain('env');
      expect(stdout).toContain('registry');

      const versionOut = await execFileAsync(process.execPath, [cliEntry, '-v']);
      expect(versionOut.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('ENOENT') && !msg.includes('Cannot find module')) {
        throw err;
      }
    }
  });
});
