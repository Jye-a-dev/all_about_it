import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { maskSecret } from '../src/core/auth-store.js';
import { run } from '../src/index.js';

const tempDirs: string[] = [];

async function createTempWorkspace(): Promise<{ root: string; homeDir: string }> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-doctor-'));
  const homeDir = path.join(root, '.home');
  tempDirs.push(root);

  await mkdir(path.join(root, 'gateway'), { recursive: true });
  await mkdir(path.join(root, 'layers', 'client', 'src'), { recursive: true });
  await mkdir(path.join(root, 'layers', 'server', 'src'), { recursive: true });
  await mkdir(homeDir, { recursive: true });

  await writeFile(
    path.join(root, 'AGENTS.md'),
    '# Root Governance\nCovers layers: client, server.\n',
    'utf8',
  );
  await writeFile(path.join(root, '.gitignore'), '.env\n.env.*\nnode_modules/\n', 'utf8');

  await writeFile(
    path.join(root, 'gateway', 'Caddyfile'),
    [
      '{$SITE_ADDRESS} {',
      '  header {',
      '    Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"',
      '    X-Content-Type-Options "nosniff"',
      '    X-Frame-Options "DENY"',
      '    -Server',
      '  }',
      '  handle /api/* {',
      '    reverse_proxy server:{$SERVER_PORT} {',
      '      flush_interval -1',
      '    }',
      '  }',
      '  handle /ai/* {',
      '    respond `{"success":false,"statusCode":503}` 503',
      '  }',
      '}',
    ].join('\n'),
    'utf8',
  );

  await writeFile(
    path.join(root, 'docker-compose.yml'),
    [
      'networks:',
      '  edge_net:',
      '    driver: bridge',
      '  data_net:',
      '    driver: bridge',
      '    internal: true',
      'services:',
      '  caddy:',
      '    ports:',
      '      - "80:80"',
      '      - "443:443"',
      '    networks:',
      '      - edge_net',
      '  postgres:',
      '    expose:',
      '      - "5432"',
      '    networks:',
      '      - data_net',
      '  redis:',
      '    expose:',
      '      - "6379"',
      '    networks:',
      '      - data_net',
    ].join('\n'),
    'utf8',
  );

  await writeFile(
    path.join(root, 'layers', 'client', 'next.config.ts'),
    'export default { productionBrowserSourceMaps: false };\n',
    'utf8',
  );
  await writeFile(
    path.join(root, 'layers', 'client', 'src', 'app.tsx'),
    'export const App = () => "clean";\n',
    'utf8',
  );

  return { root, homeDir };
}

async function runDoctorCli(args: string[], homeDir: string): Promise<{
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const prevExitCode = process.exitCode;
  const prevHome = process.env.ALLABOUTIT_HOME;
  process.exitCode = 0;
  process.env.ALLABOUTIT_HOME = homeDir;

  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const origStdoutWrite = process.stdout.write.bind(process.stdout);
  const origStderrWrite = process.stderr.write.bind(process.stderr);

  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdoutChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderrChunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  }) as typeof process.stderr.write;

  try {
    await run(['node', 'allaboutit', ...args]);
    return {
      exitCode: Number(process.exitCode ?? 0),
      stdout: stdoutChunks.join(''),
      stderr: stderrChunks.join(''),
    };
  } finally {
    process.stdout.write = origStdoutWrite;
    process.stderr.write = origStderrWrite;
    process.exitCode = prevExitCode;
    if (prevHome === undefined) {
      delete process.env.ALLABOUTIT_HOME;
    } else {
      process.env.ALLABOUTIT_HOME = prevHome;
    }
  }
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe('allaboutit doctor — Red-Team Security Regression Suite', () => {
  it('passes with exit code 0 and valid JSON on a hardened workspace', async () => {
    const { root, homeDir } = await createTempWorkspace();
    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);

    expect(res.exitCode).toBe(0);
    const parsed = JSON.parse(res.stdout) as {
      success: boolean;
      data: { summary: { errors: number; warnings: number } };
    };
    expect(parsed.success).toBe(true);
    expect(parsed.data.summary.errors).toBe(0);
  });

  it('Attack 1: detects dangerouslySetInnerHTML XSS in layers/client/src', async () => {
    const { root, homeDir } = await createTempWorkspace();
    await writeFile(
      path.join(root, 'layers', 'client', 'src', 'xss.tsx'),
      'export const Bad = () => <div dangerouslySetInnerHTML={{ __html: "x" }} />;\n',
      'utf8',
    );

    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);
    expect(res.exitCode).toBe(1);
    const parsed = JSON.parse(res.stdout) as {
      success: boolean;
      data: { findings: Array<{ category: string; file?: string; line?: number }> };
    };
    expect(parsed.success).toBe(false);
    expect(
      parsed.data.findings.some(
        (f) => f.category === 'security-scan' && f.file === 'layers/client/src/xss.tsx' && f.line === 1,
      ),
    ).toBe(true);
  });

  it('Attack 2: detects hardcoded http://localhost:3000 with exact file:line', async () => {
    const { root, homeDir } = await createTempWorkspace();
    await writeFile(
      path.join(root, 'layers', 'client', 'src', 'api.ts'),
      'export const API = "http://localhost:3000/api";\n',
      'utf8',
    );

    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);
    expect(res.exitCode).toBe(1);
    const parsed = JSON.parse(res.stdout) as {
      success: boolean;
      data: { findings: Array<{ category: string; file?: string; line?: number }> };
    };
    expect(parsed.success).toBe(false);
    expect(
      parsed.data.findings.some(
        (f) => f.category === 'security-scan' && f.file === 'layers/client/src/api.ts' && f.line === 1,
      ),
    ).toBe(true);
  });

  it('Attack 3: detects leaked secret and masks it via maskSecret() without exposing raw value', async () => {
    const { root, homeDir } = await createTempWorkspace();
    const fakeSecret = 'ghp_1234567890abcdefghijklmnop';
    await writeFile(
      path.join(root, 'layers', 'server', 'src', 'leak.ts'),
      `export const token = "${fakeSecret}";\n`,
      'utf8',
    );

    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);
    expect(res.exitCode).toBe(1);
    expect(res.stdout).not.toContain(fakeSecret);
    expect(res.stdout).toContain(maskSecret(fakeSecret));
  });

  it('Attack 4: detects exposed host ports on postgres in docker-compose.yml', async () => {
    const { root, homeDir } = await createTempWorkspace();
    await writeFile(
      path.join(root, 'docker-compose.yml'),
      [
        'networks:',
        '  data_net:',
        '    driver: bridge',
        '    internal: true',
        'services:',
        '  postgres:',
        '    ports:',
        '      - "5432:5432"',
        '    networks:',
        '      - data_net',
      ].join('\n'),
      'utf8',
    );

    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);
    expect(res.exitCode).toBe(1);
    const parsed = JSON.parse(res.stdout) as {
      data: { findings: Array<{ category: string; id: string }> };
    };
    expect(
      parsed.data.findings.some(
        (f) => f.category === 'infra-ports' && f.id === 'infra-compose-host-port-postgres',
      ),
    ).toBe(true);
  });

  it('Attack 5: detects missing X-Frame-Options or HSTS in gateway/Caddyfile', async () => {
    const { root, homeDir } = await createTempWorkspace();
    await writeFile(
      path.join(root, 'gateway', 'Caddyfile'),
      '{$SITE_ADDRESS} {\n  handle /api/* {\n    reverse_proxy server:{$SERVER_PORT} {\n      flush_interval -1\n    }\n  }\n}\n',
      'utf8',
    );

    const res = await runDoctorCli(['doctor', '--dir', root, '--json'], homeDir);
    expect(res.exitCode).toBe(1);
    const parsed = JSON.parse(res.stdout) as {
      data: { findings: Array<{ category: string; severity: string }> };
    };
    expect(
      parsed.data.findings.some((f) => f.category === 'infra-ports' && f.severity === 'error'),
    ).toBe(true);
  });

  it('--fix removes nested layers/*/.git and tightens auth.json permissions on POSIX', async () => {
    const { root, homeDir } = await createTempWorkspace();
    const nestedGit = path.join(root, 'layers', 'client', '.git');
    await mkdir(nestedGit, { recursive: true });
    await writeFile(path.join(nestedGit, 'HEAD'), 'ref: refs/heads/main\n', 'utf8');

    const authPath = path.join(homeDir, 'auth.json');
    await writeFile(authPath, '{"accessToken":"tok"}', 'utf8');
    if (process.platform !== 'win32') {
      await chmod(authPath, 0o644);
    }

    const strictBefore = await runDoctorCli(['doctor', '--dir', root, '--strict', '--json'], homeDir);
    expect(strictBefore.exitCode).toBe(1);

    const fixed = await runDoctorCli(['doctor', '--dir', root, '--fix', '--strict', '--json'], homeDir);
    expect(fixed.exitCode).toBe(0);
    const parsed = JSON.parse(fixed.stdout) as {
      success: boolean;
      data: { appliedFixes: string[]; summary: { errors: number; warnings: number } };
    };
    expect(parsed.success).toBe(true);
    expect(parsed.data.summary.errors).toBe(0);
    expect(parsed.data.summary.warnings).toBe(0);
    expect(parsed.data.appliedFixes.some((m) => m.includes('layers/client/.git'))).toBe(true);

    if (process.platform !== 'win32') {
      const info = await stat(authPath);
      expect(info.mode & 0o077).toBe(0);
    }
  });
});
