import { existsSync } from 'node:fs';
import path from 'node:path';
import { select, spinner } from '@clack/prompts';
import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { assertSafeTargetDir } from '../core/integrity-guard.js';
import { loadAvailableStacks, type StackDescriptor } from '../core/registry-resolver.js';
import { stitchWorkspace, type StitchLayer } from '../core/stitcher.js';
import { fetchAndExtractTemplate } from '../core/template-fetcher.js';
import { assertNotCancelled } from '../index.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

export interface AddCommandOptions {
  force?: boolean;
}

export interface AddExecutionDeps {
  cwd?: string;
  fetchImpl?: typeof fetch;
}

const VALID_LAYERS = new Set<StitchLayer>(['client', 'server', 'ai', 'cli']);

function assertValidWorkspace(projectDir: string): void {
  const hasAgents = existsSync(path.join(projectDir, 'AGENTS.md'));
  const hasCompose = existsSync(path.join(projectDir, 'docker-compose.yml'));
  const hasLayers = existsSync(path.join(projectDir, 'layers'));

  if (!hasAgents && !hasCompose && !hasLayers) {
    throw new Error(
      'Current directory is not a valid AllAboutIT workspace (missing AGENTS.md, docker-compose.yml, or layers/).',
    );
  }
}

export async function executeAdd(
  layerArg: string,
  frameworkArg: string | undefined,
  options: AddCommandOptions,
  globals: GlobalCliOptions,
  deps: AddExecutionDeps = {},
): Promise<void> {
  const printer = createPrinter(globals);
  const config = resolveCliConfig({ apiUrl: globals.apiUrl });
  const projectDir = path.resolve(deps.cwd ?? process.cwd());
  const normalizedLayer = layerArg.trim().toLowerCase() as StitchLayer;

  if (!VALID_LAYERS.has(normalizedLayer)) {
    throw new Error(`Unsupported layer "${layerArg}". Expected one of: client, server, ai, cli.`);
  }

  assertValidWorkspace(projectDir);

  const { stacks, source: registrySource } = await loadAvailableStacks({
    apiUrl: config.apiUrl,
    homeDir: config.homeDir,
    cacheDir: config.cacheDir,
    layer: normalizedLayer,
    fetchImpl: deps.fetchImpl,
    onOfflineFallback: (reason) => {
      printer.warn(`Offline mode (${reason}); using cached registry.`);
    },
  });

  if (stacks.length === 0) {
    throw new Error(`No templates found for layer "${normalizedLayer}" in registry or cache.`);
  }

  const interactive =
    !globals.json && !globals.yes && globals.input !== false && process.stdout.isTTY !== false;

  let chosenStack: StackDescriptor | undefined;
  if (frameworkArg) {
    const query = frameworkArg.trim().toLowerCase();
    chosenStack = stacks.find(
      (s) => s.slug.toLowerCase() === query || s.name.toLowerCase() === query,
    );
    if (!chosenStack) {
      throw new Error(`Framework "${frameworkArg}" not found for layer "${normalizedLayer}".`);
    }
  } else if (interactive) {
    const selectedSlug = assertNotCancelled(
      await select({
        message: `Select template for layer "${normalizedLayer}"`,
        options: stacks.map((s) => ({
          value: s.slug,
          label: `${s.name} (${s.slug})`,
        })),
      }),
    );
    chosenStack = stacks.find((s) => s.slug === selectedSlug);
  } else {
    chosenStack = stacks[0];
  }

  if (!chosenStack) {
    throw new Error(`Unable to resolve a template for layer "${normalizedLayer}".`);
  }

  const layerTargetDir = await assertSafeTargetDir(path.join('layers', normalizedLayer), {
    baseDir: projectDir,
    force: options.force,
  });

  const spin = interactive ? spinner() : null;
  spin?.start(`Fetching ${normalizedLayer} template (${chosenStack.slug})...`);

  const fetchResult = await fetchAndExtractTemplate({
    repoUrl: chosenStack.repoUrl,
    targetDir: layerTargetDir,
    baseDir: projectDir,
    expectedSha256: chosenStack.expectedSha256,
    force: options.force,
    fetchImpl: deps.fetchImpl,
  });
  spin?.stop(`Staged ${normalizedLayer} (${chosenStack.slug})`);

  const stitchResult = await stitchWorkspace({
    projectDir,
    layers: [normalizedLayer],
  });

  const payload = {
    command: 'add',
    layer: normalizedLayer,
    framework: chosenStack.slug,
    targetDir: fetchResult.targetDir,
    sha256: fetchResult.sha256,
    registrySource,
    layers: stitchResult.layers,
    generatedFiles: stitchResult.generatedFiles,
  };

  if (globals.json) {
    printer.json({ success: true, data: payload });
    return;
  }

  printer.success(`Added layer "${normalizedLayer}" (${chosenStack.slug}) and updated workspace config.`);
}

export function createAddCommand(): Command {
  return new Command('add')
    .description('Add a new layer or framework template to an existing project')
    .argument('<layer>', 'Target layer (client, server, ai, cli)')
    .argument('[framework]', 'Framework slug from the active registry')
    .option('--force', 'Allow overwriting an existing non-empty layer directory', false)
    .action(
      async (
        layer: string,
        framework: string | undefined,
        options: AddCommandOptions,
        cmd: Command,
      ) => {
        const globals = cmd.optsWithGlobals<GlobalCliOptions>();
        await executeAdd(layer, framework, options, globals);
      },
    );
}
