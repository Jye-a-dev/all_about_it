import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type EphemeralRedisServer, isTcpReachable, startEphemeralRedis } from './local-redis-fallback.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

function loadEnvDefaults(filePath: string): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    if (process.env[key] !== undefined && process.env[key] !== '') continue;
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

function isValid32ByteKey(val: string): boolean {
  const trimmed = val.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return true;
  try {
    return Buffer.from(trimmed, 'base64').length === 32;
  } catch {
    return false;
  }
}

interface Envelope<T> {
  success: boolean;
  data: T;
  error?: { message?: string | string[] };
}

interface LoginData {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    role: string;
    username: string;
  };
}

describe('AllAboutIT v_0.0.1 — Full-Stack Cross-Layer E2E Suite (task[001]-022)', () => {
  let app: INestApplication;
  let baseUrl = '';
  let ephemeralRedis: EphemeralRedisServer | null = null;
  let prismaService: {
    preset: { deleteMany: (args: unknown) => Promise<unknown> };
    user: { deleteMany: (args: unknown) => Promise<unknown> };
  };

  const runSuffix = randomUUID().slice(0, 8);
  const memberAUsername = `e2e_member_a_${runSuffix}`;
  const memberBUsername = `e2e_member_b_${runSuffix}`;
  const createdUserIds: string[] = [];
  const createdPresetIds: string[] = [];

  let memberAToken = '';
  let memberBToken = '';

  async function apiRequest<T>(
    endpoint: string,
    options: RequestInit & { token?: string } = {},
  ): Promise<{ status: number; headers: Headers; body: Envelope<T> }> {
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (options.token) {
      headers.set('Authorization', `Bearer ${options.token}`);
    }

    const res = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers,
    });
    const body = (await res.json()) as Envelope<T>;
    return { status: res.status, headers: res.headers, body };
  }

  beforeAll(async () => {
    loadEnvDefaults(path.join(REPO_ROOT, 'layers/server/.env'));
    loadEnvDefaults(path.join(REPO_ROOT, '.env'));

    process.env.NODE_ENV = 'development';

    if (!isValid32ByteKey(process.env.TOKEN_ENCRYPTION_KEY ?? '')) {
      process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    }

    if (!process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID.trim().length === 0) {
      process.env.GOOGLE_CLIENT_ID = 'e2e-google-client-id.apps.googleusercontent.com';
    }

    const rawRedisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379/0';
    let redisReachable = false;
    try {
      const parsed = new URL(rawRedisUrl);
      redisReachable = await isTcpReachable(
        parsed.hostname || '127.0.0.1',
        Number(parsed.port || 6379),
      );
    } catch {
      redisReachable = false;
    }

    if (!redisReachable) {
      ephemeralRedis = await startEphemeralRedis();
      process.env.REDIS_URL = ephemeralRedis.url;
    }

    const [{ AppModule }, { configureHttpHardening }, { PrismaService }] = await Promise.all([
      import('../../layers/server/src/app.module.js'),
      import('../../layers/server/src/common/security/http-hardening.js'),
      import('../../layers/server/src/prisma/prisma.service.js'),
    ]);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    const configService = app.get(ConfigService);
    configureHttpHardening(app, {
      nodeEnv: configService.get('NODE_ENV'),
      apiPrefix: configService.get('API_PREFIX'),
      corsAllowedOrigins: configService.get('CORS_ALLOWED_ORIGINS'),
      clientPortalUrl: configService.get('CLIENT_PORTAL_URL'),
      enableSwagger: false,
      swaggerPath: configService.get('SWAGGER_PATH'),
    });

    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    prismaService = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      if (prismaService) {
        if (createdPresetIds.length > 0) {
          await prismaService.preset.deleteMany({
            where: { id: { in: createdPresetIds } },
          });
        }
        if (createdUserIds.length > 0) {
          await prismaService.preset.deleteMany({
            where: { ownerId: { in: createdUserIds } },
          });
          await prismaService.user.deleteMany({
            where: { id: { in: createdUserIds } },
          });
        }
      }
    } finally {
      if (app) {
        const httpServer = app.getHttpServer() as { closeAllConnections?: () => void };
        httpServer.closeAllConnections?.();
        await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 4000))]);
      }
      await ephemeralRedis?.close();
    }
  });

  it('TC-E2E-01 — Health, Observability & Edge Contract', async () => {
    const { status, headers, body } = await apiRequest<{
      status: string;
      services: { database: string; redis: string };
    }>('/api/health');

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
    expect(body.data.services.database).toBe('up');
    expect(body.data.services.redis).toBe('up');
    expect(headers.get('x-request-id')).toBeTruthy();

    const caddyfile = readFileSync(path.join(REPO_ROOT, 'gateway/Caddyfile'), 'utf8');
    expect(caddyfile).toContain('reverse_proxy cl_user:{$CL_USER_PORT}');
    expect(caddyfile).toContain('handle /api/*');
    expect(caddyfile).toContain('reverse_proxy server:{$SERVER_PORT}');
    expect(caddyfile).toContain('flush_interval -1');
    expect(caddyfile).toContain('handle /ai/*');
    expect(caddyfile).toContain('503');
    expect(caddyfile).toContain('v_0.0.2');
    expect(caddyfile).toContain('Strict-Transport-Security');
    expect(caddyfile).toContain('X-Frame-Options "DENY"');
    expect(caddyfile).toContain('X-Content-Type-Options "nosniff"');
    expect(caddyfile).toContain('Permissions-Policy');
  });

  it('TC-E2E-02 — Auth, Session & 4-Role RBAC Guardrails', async () => {
    const unauth = await apiRequest('/api/v1/presets');
    expect(unauth.status).toBe(401);

    const loginA = await apiRequest<LoginData>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ dev_username: memberAUsername }),
    });
    expect(loginA.status).toBe(200);
    expect(loginA.body.data.user.role).toBe('MEMBER');
    memberAToken = loginA.body.data.accessToken;
    createdUserIds.push(loginA.body.data.user.id);

    const loginB = await apiRequest<LoginData>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ dev_username: memberBUsername }),
    });
    expect(loginB.status).toBe(200);
    expect(loginB.body.data.user.role).toBe('MEMBER');
    memberBToken = loginB.body.data.accessToken;
    createdUserIds.push(loginB.body.data.user.id);

    const adminStatsAttempt = await apiRequest('/api/v1/admin/stats', {
      token: memberAToken,
    });
    expect(adminStatsAttempt.status).toBe(403);

    const adminSyncAttempt = await apiRequest('/api/v1/admin/sync', {
      method: 'POST',
      token: memberAToken,
      body: JSON.stringify({}),
    });
    expect(adminSyncAttempt.status).toBe(403);

    const roleEscalationAttempt = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ dev_username: memberAUsername, role: 'ADMIN' }),
    });
    expect(roleEscalationAttempt.status).toBe(400);
  });

  it('TC-E2E-03 — Public Registry, Skill Tree & Architecture Calculator Cache', async () => {
    const registryRes = await apiRequest('/api/v1/registry');
    expect(registryRes.status).toBe(200);
    expect(registryRes.body.success).toBe(true);
    expect(registryRes.body.data).toBeDefined();

    const stacksRes = await apiRequest('/api/v1/stacks');
    expect(stacksRes.status).toBe(200);
    expect(stacksRes.body.success).toBe(true);

    const skillsRes = await apiRequest('/api/v1/skills/tree', {
      token: memberAToken,
    });
    expect(skillsRes.status).toBe(200);
    expect(skillsRes.body.success).toBe(true);

    const payload = {
      scale: 'Solo',
      field: 'Web',
      domain: `E2E-${runSuffix}`,
      stackSlugs: [],
      trafficTier: 'low',
    };

    const firstEstimate = await apiRequest<{
      cached: boolean;
      infrastructureEstimate: { envPreview: Record<string, string> };
    }>('/api/v1/calculator/estimate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(firstEstimate.status).toBe(200);
    expect(firstEstimate.body.success).toBe(true);
    expect(firstEstimate.body.data.cached).toBe(false);

    const envPreview = firstEstimate.body.data.infrastructureEstimate.envPreview;
    expect(envPreview.CL_USER_PORT).toBe('5000');
    expect(envPreview.SERVER_PORT).toBe('3000');
    expect(envPreview.POSTGRES_PORT).toBe('5432');
    expect(envPreview.REDIS_PORT).toBe('6379');

    const secondEstimate = await apiRequest<{ cached: boolean }>('/api/v1/calculator/estimate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(secondEstimate.status).toBe(200);
    expect(secondEstimate.body.data.cached).toBe(true);
  });

  it('TC-E2E-04 — Presets CRUD, IDOR Isolation, Env Injection & Integration Export', async () => {
    const stacksListRes = await apiRequest<
      Array<{ slug: string; layer: string }> | { items?: Array<{ slug: string; layer: string }> }
    >('/api/v1/stacks');
    expect(stacksListRes.status).toBe(200);
    const stackItems = Array.isArray(stacksListRes.body.data)
      ? stacksListRes.body.data
      : (stacksListRes.body.data?.items ?? []);
    const activeStack = stackItems[0];
    expect(activeStack).toBeDefined();
    const selectedLayersJson = { [activeStack!.layer]: activeStack!.slug };

    const createRes = await apiRequest<{ id: string; title: string }>('/api/v1/presets', {
      method: 'POST',
      token: memberAToken,
      body: JSON.stringify({
        title: `E2E Preset ${runSuffix}`,
        field: 'Web',
        domain: 'SaaS',
        scale: 'Solo',
        selectedLayersJson,
      }),
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const presetId = createRes.body.data.id;
    createdPresetIds.push(presetId);

    // IDOR isolation: MEMBER B cannot read, update, delete, or export MEMBER A's preset
    const idorGet = await apiRequest(`/api/v1/presets/${presetId}`, { token: memberBToken });
    expect(idorGet.status).toBe(403);

    const idorPut = await apiRequest(`/api/v1/presets/${presetId}`, {
      method: 'PUT',
      token: memberBToken,
      body: JSON.stringify({ title: 'Hijacked Title' }),
    });
    expect(idorPut.status).toBe(403);

    const idorDelete = await apiRequest(`/api/v1/presets/${presetId}`, {
      method: 'DELETE',
      token: memberBToken,
    });
    expect(idorDelete.status).toBe(403);

    const idorGithubExport = await apiRequest('/api/v1/export/github', {
      method: 'POST',
      token: memberBToken,
      body: JSON.stringify({ presetId, repoName: `e2e-idor-${runSuffix}` }),
    });
    expect(idorGithubExport.status).toBe(403);

    // Env / Command injection guardrails
    const injectNodeOptions = await apiRequest('/api/v1/presets', {
      method: 'POST',
      token: memberAToken,
      body: JSON.stringify({
        title: `Evil Env ${runSuffix}`,
        scale: 'Solo',
        selectedLayersJson,
        generatedEnv: 'NODE_OPTIONS=--require ./evil.js\n',
      }),
    });
    expect(injectNodeOptions.status).toBe(400);

    const injectSubshell = await apiRequest(`/api/v1/presets/${presetId}`, {
      method: 'PUT',
      token: memberAToken,
      body: JSON.stringify({
        generatedEnv: 'APP_NAME=$(whoami)\n',
      }),
    });
    expect(injectSubshell.status).toBe(400);

    // Google Drive minimal scope (drive.file) + CSRF state
    const driveAuthRes = await apiRequest<{ authUrl: string; state: string; scope: string }>(
      '/api/v1/export/drive/auth-url',
      { token: memberAToken },
    );
    expect(driveAuthRes.status).toBe(200);
    const driveAuthUrl = new URL(driveAuthRes.body.data.authUrl);
    expect(driveAuthUrl.searchParams.get('scope')).toBe(
      'https://www.googleapis.com/auth/drive.file',
    );
    expect(driveAuthUrl.searchParams.get('state')).toBeTruthy();

    // Owner deletes preset cleanly
    const deleteRes = await apiRequest(`/api/v1/presets/${presetId}`, {
      method: 'DELETE',
      token: memberAToken,
    });
    expect(deleteRes.status).toBe(200);
  });

  it('TC-E2E-05 — 1-Way Readonly CMS Sync Boundary', async () => {
    const { GOOGLE_READONLY_SCOPES } = await import('../../layers/server/src/cms/cms.constants.js');
    expect(GOOGLE_READONLY_SCOPES).toEqual([
      'https://www.googleapis.com/auth/spreadsheets.readonly',
      'https://www.googleapis.com/auth/drive.readonly',
    ]);

    const adminEmail = process.env.DEV_ADMIN_EMAIL?.trim();
    const adminPassword = process.env.DEV_ADMIN_PASSWORD ?? '';
    expect(adminEmail).toBeTruthy();
    expect(adminPassword).toBeTruthy();

    const adminLogin = await apiRequest<LoginData>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.user.role).toBe('ADMIN');

    const logsRes = await apiRequest('/api/v1/admin/sync/logs', {
      token: adminLogin.body.data.accessToken,
    });
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.success).toBe(true);
  });

  it('TC-E2E-06 — Layer 7 CLI End-to-End Scaffolding & Doctor Audit', async () => {
    const cliEntry = path.join(REPO_ROOT, 'layers/cli/dist/index.js');
    expect(existsSync(cliEntry)).toBe(true);

    const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'allaboutit-e2e-'));
    try {
      const projectName = 'e2e-scaffold-app';
      const projectDir = path.join(tempRoot, projectName);

      await execFileAsync(
        process.execPath,
        [cliEntry, 'init', projectName, '--scale', 'Solo', '--no-git', '--yes', '--json', '--api-url', baseUrl],
        { cwd: tempRoot },
      );

      expect(existsSync(path.join(projectDir, 'AGENTS.md'))).toBe(true);
      expect(existsSync(path.join(projectDir, 'docker-compose.yml'))).toBe(true);
      expect(existsSync(path.join(projectDir, 'gateway/Caddyfile'))).toBe(true);
      expect(existsSync(path.join(projectDir, '.env.example'))).toBe(true);

      const envExampleContent = readFileSync(path.join(projectDir, '.env.example'), 'utf8');
      expect(envExampleContent).toContain('GATEWAY_HTTP_PORT=80');
      expect(envExampleContent).toContain('GATEWAY_HTTPS_PORT=443');

      const { stdout: envSyncStdout } = await execFileAsync(
        process.execPath,
        [cliEntry, 'env', 'sync'],
        { cwd: projectDir },
      );
      expect(envSyncStdout.length).toBeGreaterThan(0);
      expect(envSyncStdout).not.toContain('JWT_SECRET=');
      expect(envSyncStdout).not.toContain('POSTGRES_PASSWORD=');

      await writeFile(
        path.join(projectDir, '.gitignore'),
        '.env\n.env.*\n!.env.example\n',
        'utf8',
      );

      const { stdout: doctorStdout } = await execFileAsync(
        process.execPath,
        [cliEntry, 'doctor', '--dir', projectDir, '--strict', '--json'],
        { cwd: projectDir },
      );
      const doctorReport = JSON.parse(doctorStdout) as {
        success: boolean;
        data: { summary: { errors: number; warnings: number } };
      };
      expect(doctorReport.success).toBe(true);
      expect(doctorReport.data.summary.errors).toBe(0);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
