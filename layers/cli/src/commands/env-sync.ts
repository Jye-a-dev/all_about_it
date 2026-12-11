import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LOCKED_PORTS, RESERVED_PORTS } from '@allaboutit/shared';
import { Command } from 'commander';
import { maskSecret } from '../core/auth-store.js';
import { detectWorkspaceLayers, type StitchLayer } from '../core/stitcher.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface EnvSyncOptions {
  dir?: string;
  force?: boolean;
  dryRun?: boolean;
  check?: boolean;
}

export interface EnvChangeItem {
  target: string;
  key: string;
  action: 'added' | 'updated' | 'port-fixed' | 'preserved';
  previewValue: string;
}

export interface EnvCheckIssue {
  target: string;
  key?: string;
  message: string;
}

export interface EnvSyncReport {
  command: 'env sync';
  projectDir: string;
  mode: 'sync' | 'dry-run' | 'check';
  activeLayers: StitchLayer[];
  targetsScanned: string[];
  changes: EnvChangeItem[];
  issues: EnvCheckIssue[];
}

const LOCKED_PORT_MAP: Record<string, number> = {
  GATEWAY_HTTP_PORT: LOCKED_PORTS.GATEWAY_HTTP_PORT,
  GATEWAY_HTTPS_PORT: LOCKED_PORTS.GATEWAY_HTTPS_PORT,
  CL_USER_PORT: LOCKED_PORTS.CL_USER_PORT,
  CLIENT_PORT: LOCKED_PORTS.CL_USER_PORT,
  CL_ADMIN_PORT: LOCKED_PORTS.CL_ADMIN_PORT,
  SERVER_PORT: LOCKED_PORTS.SERVER_PORT,
  PORT: LOCKED_PORTS.PORT,
  AI_PORT: LOCKED_PORTS.AI_PORT,
  POSTGRES_PORT: LOCKED_PORTS.POSTGRES_PORT,
  REDIS_PORT: LOCKED_PORTS.REDIS_PORT,
};

const RESERVED_PORT_SET = new Set<number>(RESERVED_PORTS);

function isSensitiveKey(key: string): boolean {
  return (
    /(?:_SECRET|_KEY|_PASSWORD|_TOKEN|_PRIVATE_KEY)$/i.test(key) ||
    key === 'DATABASE_URL' ||
    key === 'REDIS_URL' ||
    key === 'DIRECT_URL'
  );
}

function formatPreviewValue(key: string, value: string): string {
  if (value.trim().length === 0) {
    return '(empty)';
  }
  return isSensitiveKey(key) ? maskSecret(value) : value;
}

function parseEnvEntries(content: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) {
      continue;
    }
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    entries.set(key, value);
  }
  return entries;
}

function isPortViolation(key: string, value: string): boolean {
  const expected = LOCKED_PORT_MAP[key];
  if (expected === undefined) {
    return false;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    return true;
  }
  if (RESERVED_PORT_SET.has(parsed)) {
    return true;
  }
  return parsed !== expected;
}

function resolveCrossLayerDefault(
  key: string,
  templateVal: string,
  activeLayers: StitchLayer[],
): string {
  const expectedPort = LOCKED_PORT_MAP[key];
  if (expectedPort !== undefined) {
    return String(expectedPort);
  }
  if (
    key === 'CORS_ALLOWED_ORIGINS' &&
    activeLayers.includes('client') &&
    activeLayers.includes('server')
  ) {
    return `http://localhost,http://localhost:${LOCKED_PORTS.CL_USER_PORT}`;
  }
  if (key === 'SERVER_INTERNAL_URL' && activeLayers.includes('server')) {
    return `http://server:${LOCKED_PORTS.SERVER_PORT}`;
  }
  if (key === 'AI_SERVICE_URL' && activeLayers.includes('ai')) {
    return `http://ai:${LOCKED_PORTS.AI_PORT}`;
  }
  return templateVal;
}

function discoverEnvTargets(projectDir: string): Array<{ label: string; dir: string }> {
  const targets: Array<{ label: string; dir: string }> = [];
  if (existsSync(path.join(projectDir, '.env.example'))) {
    targets.push({ label: '.', dir: projectDir });
  }
  for (const layer of ['client', 'server', 'ai', 'cli'] as const) {
    const layerDir = path.join(projectDir, 'layers', layer);
    if (existsSync(path.join(layerDir, '.env.example'))) {
      targets.push({ label: `layers/${layer}`, dir: layerDir });
    }
  }
  return targets;
}

function renderMergedEnv(
  exampleContent: string,
  existingMap: Map<string, string>,
  finalValues: Map<string, string>,
): string {
  const outputLines: string[] = [];
  const emittedKeys = new Set<string>();

  for (const rawLine of exampleContent.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      outputLines.push(rawLine);
      continue;
    }
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      outputLines.push(rawLine);
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) {
      outputLines.push(rawLine);
      continue;
    }
    const value = finalValues.get(key) ?? '';
    outputLines.push(`${key}=${value}`);
    emittedKeys.add(key);
  }

  const extraKeys = [...existingMap.keys()].filter((k) => !emittedKeys.has(k));
  if (extraKeys.length > 0) {
    outputLines.push('', '# Custom / Preserved Variables');
    for (const key of extraKeys) {
      outputLines.push(`${key}=${finalValues.get(key) ?? existingMap.get(key) ?? ''}`);
    }
  }

  return `${outputLines.join('\n').replace(/\n+$/, '')}\n`;
}

export async function executeEnvSync(
  options: EnvSyncOptions,
  globals: GlobalCliOptions,
): Promise<EnvSyncReport> {
  const printer = createPrinter(globals);
  const projectDir = path.resolve(options.dir ?? '.');
  const activeLayers = await detectWorkspaceLayers(projectDir);
  const targets = discoverEnvTargets(projectDir);
  const mode: EnvSyncReport['mode'] = options.check
    ? 'check'
    : options.dryRun
      ? 'dry-run'
      : 'sync';

  const changes: EnvChangeItem[] = [];
  const issues: EnvCheckIssue[] = [];

  if (targets.length === 0) {
    issues.push({
      target: '.',
      message: 'No .env.example files found in workspace root or layers/*.',
    });
  }

  for (const target of targets) {
    const examplePath = path.join(target.dir, '.env.example');
    const envPath = path.join(target.dir, '.env');
    const exampleContent = await readFile(examplePath, 'utf8');
    const exampleMap = parseEnvEntries(exampleContent);
    const hasEnvFile = existsSync(envPath);
    const existingMap = hasEnvFile ? parseEnvEntries(await readFile(envPath, 'utf8')) : new Map();

    if (mode === 'check') {
      if (!hasEnvFile) {
        issues.push({
          target: target.label,
          message: `Missing .env file in ${target.label} (expected from .env.example).`,
        });
        continue;
      }

      for (const key of exampleMap.keys()) {
        if (!existingMap.has(key)) {
          issues.push({
            target: target.label,
            key,
            message: `Missing key ${key} in ${target.label}/.env.`,
          });
        }
      }

      for (const [key, value] of existingMap.entries()) {
        if (isPortViolation(key, value)) {
          const expected = LOCKED_PORT_MAP[key];
          issues.push({
            target: target.label,
            key,
            message: `Port violation in ${target.label}/.env: ${key}=${value} (expected ${expected}).`,
          });
        }
      }
      continue;
    }

    const finalValues = new Map<string, string>();

    for (const [key, templateVal] of exampleMap.entries()) {
      const desired = resolveCrossLayerDefault(key, templateVal, activeLayers);
      const hasExisting = existingMap.has(key);
      const existingVal = existingMap.get(key) ?? '';
      const portBroken = hasExisting && isPortViolation(key, existingVal);

      if (portBroken) {
        finalValues.set(key, desired);
        changes.push({
          target: target.label,
          key,
          action: 'port-fixed',
          previewValue: formatPreviewValue(key, desired),
        });
      } else if (!hasExisting) {
        finalValues.set(key, desired);
        changes.push({
          target: target.label,
          key,
          action: 'added',
          previewValue: formatPreviewValue(key, desired),
        });
      } else if (options.force || existingVal.trim() === '') {
        const nextVal = desired !== '' ? desired : existingVal;
        finalValues.set(key, nextVal);
        changes.push({
          target: target.label,
          key,
          action: nextVal !== existingVal ? 'updated' : 'preserved',
          previewValue: formatPreviewValue(key, nextVal),
        });
      } else {
        finalValues.set(key, existingVal);
        changes.push({
          target: target.label,
          key,
          action: 'preserved',
          previewValue: formatPreviewValue(key, existingVal),
        });
      }
    }

    for (const [key, existingVal] of existingMap.entries()) {
      if (!finalValues.has(key)) {
        if (isPortViolation(key, existingVal)) {
          const locked = String(LOCKED_PORT_MAP[key]);
          finalValues.set(key, locked);
          changes.push({
            target: target.label,
            key,
            action: 'port-fixed',
            previewValue: formatPreviewValue(key, locked),
          });
        } else {
          finalValues.set(key, existingVal);
        }
      }
    }

    if (mode === 'sync') {
      const rendered = renderMergedEnv(exampleContent, existingMap, finalValues);
      await writeFile(envPath, rendered, 'utf8');
    }
  }

  const report: EnvSyncReport = {
    command: 'env sync',
    projectDir,
    mode,
    activeLayers,
    targetsScanned: targets.map((t) => t.label),
    changes,
    issues,
  };

  const hasFailure = issues.length > 0;
  if (hasFailure) {
    process.exitCode = 1;
  }

  if (globals.json) {
    printer.json({
      success: !hasFailure,
      data: report,
      ...(hasFailure ? { error: `${issues.length} environment issue(s) detected.` } : {}),
    });
    return report;
  }

  if (hasFailure) {
    for (const issue of issues) {
      printer.error(`[${issue.target}] ${issue.message}`);
    }
    return report;
  }

  if (mode === 'check') {
    printer.success(
      `Environment check passed across ${targets.length} target(s) (${activeLayers.join(', ') || 'root'}).`,
    );
    return report;
  }

  const mutated = changes.filter((c) => c.action !== 'preserved');
  const prefix = mode === 'dry-run' ? '[dry-run] ' : '';
  for (const item of mutated) {
    printer.info(`${prefix}[${item.target}] ${item.action}: ${item.key}=${item.previewValue}`);
  }
  printer.success(
    `${prefix}Synced ${targets.length} target(s): ${mutated.length} updated/added, ${changes.length - mutated.length} preserved.`,
  );

  return report;
}

export function createEnvCommand(): Command {
  const envCmd = new Command('env').description('Manage environment files across project layers');

  envCmd
    .command('sync')
    .description('Synchronize .env files from .env.example templates with locked port enforcement')
    .option('--dir <path>', 'Target workspace directory', '.')
    .option('--force', 'Overwrite existing non-empty values with template defaults', false)
    .option('--dry-run', 'Preview planned env changes without writing to disk', false)
    .option('--check', 'Validate .env completeness and port locks (exit 1 on mismatch)', false)
    .action(async (options: EnvSyncOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      await executeEnvSync(options, globals);
    });

  return envCmd;
}
