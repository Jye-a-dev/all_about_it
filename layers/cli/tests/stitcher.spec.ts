import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stitchWorkspace } from '../src/core/stitcher.js';

describe('stitcher', () => {
  let projectDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-stitch-test-'));
  });

  afterEach(async () => {
    await rm(projectDir, { recursive: true, force: true });
  });

  it('stitches Caddyfile, docker-compose.yml, .env.example, and merged AGENTS.md with locked ports', async () => {
    await mkdir(path.join(projectDir, 'layers', 'client'), { recursive: true });
    await mkdir(path.join(projectDir, 'layers', 'server'), { recursive: true });
    await mkdir(path.join(projectDir, 'layers', 'ai'), { recursive: true });

    await writeFile(path.join(projectDir, 'layers', 'client', 'AGENTS.md'), 'Client layer rule', 'utf8');
    await writeFile(path.join(projectDir, 'layers', 'server', 'AGENTS.md'), 'Server layer rule', 'utf8');
    await writeFile(path.join(projectDir, 'layers', 'ai', 'AGENTS.md'), 'AI layer rule', 'utf8');

    const res = await stitchWorkspace({
      projectDir,
      projectName: 'demo-app',
      scale: 'DATN',
    });

    expect(res.layers).toEqual(['client', 'server', 'ai']);

    const caddy = await readFile(path.join(projectDir, 'gateway', 'Caddyfile'), 'utf8');
    expect(caddy).toContain('handle /api/*');
    expect(caddy).toContain('handle /ai/*');
    expect(caddy).toContain('flush_interval -1');
    expect(caddy).toContain('reverse_proxy client:{$CLIENT_PORT}');

    const compose = await readFile(path.join(projectDir, 'docker-compose.yml'), 'utf8');
    expect(compose).toContain('edge_net:');
    expect(compose).toContain('internal: true');
    expect(compose).toContain('"80:80"');
    expect(compose).toContain('"443:443"');
    expect(compose).toContain('expose:');
    expect(compose).not.toContain('7000');
    expect(compose).not.toContain('8000');
    expect(compose).not.toContain('9000');

    const envExample = await readFile(path.join(projectDir, '.env.example'), 'utf8');
    expect(envExample).toContain('CLIENT_PORT=5000');
    expect(envExample).toContain('SERVER_PORT=3000');
    expect(envExample).toContain('AI_PORT=3100');

    const agentsMd = await readFile(path.join(projectDir, 'AGENTS.md'), 'utf8');
    expect(agentsMd).toContain('Client layer rule');
    expect(agentsMd).toContain('Server layer rule');
    expect(agentsMd).toContain('AI layer rule');
    expect(agentsMd).toContain('DATN');
  });
});
