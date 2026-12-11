import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { fetchRegistryWithCache, getRegistryCachePath } from '../core/registry-cache.js';
import { extractStacksFromRegistry } from '../core/registry-resolver.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface RegistrySyncOptions {
  force?: boolean;
}

export interface RegistrySyncDeps {
  fetchImpl?: typeof fetch;
}

export interface RegistrySyncReport {
  command: 'registry sync';
  status: '200 Updated' | '304 Not Modified' | 'Offline Fallback';
  source: 'network' | 'cache-304' | 'offline-fallback';
  offlineFallback: boolean;
  versionHash: string | null;
  etag: string | null;
  fetchedAt: string;
  stackCount: number;
  presetCount: number;
  cachePath: string;
}

export async function executeRegistrySync(
  options: RegistrySyncOptions,
  globals: GlobalCliOptions,
  deps: RegistrySyncDeps = {},
): Promise<RegistrySyncReport> {
  const printer = createPrinter(globals);
  const config = resolveCliConfig({ apiUrl: globals.apiUrl });
  let fallbackReason: string | null = null;

  const result = await fetchRegistryWithCache({
    apiUrl: config.apiUrl,
    homeDir: config.homeDir,
    cacheDir: config.cacheDir,
    force: Boolean(options.force),
    fetchImpl: deps.fetchImpl,
    onOfflineFallback: (reason) => {
      fallbackReason = reason;
      printer.warn(`Registry unreachable (${reason}); using cached snapshot.`);
    },
  });

  const stackCount = extractStacksFromRegistry(result.registry).length;
  const presetCount = Array.isArray(result.registry.presets) ? result.registry.presets.length : 0;
  const status: RegistrySyncReport['status'] =
    result.source === 'cache-304'
      ? '304 Not Modified'
      : result.source === 'offline-fallback'
        ? 'Offline Fallback'
        : '200 Updated';

  const report: RegistrySyncReport = {
    command: 'registry sync',
    status,
    source: result.source,
    offlineFallback: result.source === 'offline-fallback',
    versionHash: result.versionHash,
    etag: result.etag,
    fetchedAt: result.fetchedAt,
    stackCount,
    presetCount,
    cachePath: getRegistryCachePath(config.cacheDir),
  };

  if (globals.json) {
    printer.json({ success: true, data: report });
    return report;
  }

  if (result.source === 'cache-304') {
    printer.info(
      `Registry up-to-date (304 Not Modified) — ${stackCount} stack(s), ${presetCount} preset(s) [hash: ${result.versionHash ?? 'n/a'}].`,
    );
  } else if (result.source === 'offline-fallback') {
    printer.info(
      `Retained offline cache (${fallbackReason ?? 'network unavailable'}) — ${stackCount} stack(s), ${presetCount} preset(s).`,
    );
  } else {
    printer.success(
      `Registry synced (200 Updated) — ${stackCount} stack(s), ${presetCount} preset(s) [hash: ${result.versionHash ?? 'n/a'}].`,
    );
  }

  return report;
}

export function createRegistryCommand(): Command {
  const registryCmd = new Command('registry').description(
    'Manage local AllAboutIT template registry cache',
  );

  registryCmd
    .command('sync')
    .description('Sync template registry from API with ETag caching and offline fallback')
    .option('--force', 'Bypass ETag cache and force fresh download from registry', false)
    .action(async (options: RegistrySyncOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      await executeRegistrySync(options, globals);
    });

  return registryCmd;
}
