import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { intro, multiselect, outro, select, spinner, text } from '@clack/prompts';
import { Command } from 'commander';
import { resolveCliConfig } from '../config/cli-env.js';
import { ApiClient } from '../core/api-client.js';
import { assertSafeTargetDir } from '../core/integrity-guard.js';
import { loadAvailableStacks, type StackDescriptor } from '../core/registry-resolver.js';
import { stitchWorkspace, type StitchLayer } from '../core/stitcher.js';
import { fetchAndExtractTemplate } from '../core/template-fetcher.js';
import { assertNotCancelled } from '../index.js';
import { createPrinter } from '../lib/printer.js';
import type { GlobalCliOptions } from './login.js';

const execFileAsync = promisify(execFile);

export interface InitCommandOptions {
  preset?: string;
  scale?: string;
  stack?: string;
  force?: boolean;
  git?: boolean;
}

interface PresetResponse {
  id: string;
  title?: string;
  scale?: string;
  selectedLayersJson: Record<string, string | string[]> | string[];
  generatedEnv?: string | null;
}

export interface InitExecutionDeps {
  cwd?: string;
  fetchImpl?: typeof fetch;
}

const VALID_SCALES = ['Solo', 'DAMH', 'DATN', 'Startup'] as const;

function parseSlugsFromPreset(selectedLayersJson: PresetResponse['selectedLayersJson']): string[] {
  if (Array.isArray(selectedLayersJson)) {
    return selectedLayersJson.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  }
  const slugs: string[] = [];
  for (const val of Object.values(selectedLayersJson)) {
    if (typeof val === 'string' && val.trim().length > 0) {
      slugs.push(val.trim());
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim().length > 0) {
          slugs.push(item.trim());
        }
      }
    }
  }
  return slugs;
}

function resolveSelectedStacks(
  allStacks: StackDescriptor[],
  requestedSlugs: string[],
): StackDescriptor[] {
  const bySlug = new Map(allStacks.map((s) => [s.slug, s]));
  const selected: StackDescriptor[] = [];
  for (const slug of requestedSlugs) {
    const found = bySlug.get(slug);
    if (!found) {
      throw new Error(`Stack "${slug}" not found in active registry or cache.`);
    }
    selected.push(found);
  }
  return selected;
}

async function runInteractiveWizard(
  initialName: string | undefined,
  initialScale: string | undefined,
  availableStacks: StackDescriptor[],
): Promise<{ projectName: string; scale: string; stacks: StackDescriptor[] }> {
  intro('AllAboutIT Project Initializer');

  const projectName = initialName
    ? initialName
    : assertNotCancelled(
        await text({
          message: 'Project directory name',
          placeholder: 'my-allaboutit-app',
          defaultValue: 'my-allaboutit-app',
          validate: (val) => (!val || val.trim().length === 0 ? 'Project name is required' : undefined),
        }),
      );

  const scale = initialScale
    ? initialScale
    : assertNotCancelled(
        await select({
          message: 'Select project scale',
          options: VALID_SCALES.map((s) => ({ value: s, label: s })),
        }),
      );

  if (availableStacks.length === 0) {
    return { projectName, scale, stacks: [] };
  }

  const chosenSlugs = assertNotCancelled(
    await multiselect({
      message: 'Select layer templates to stitch',
      options: availableStacks.map((s) => ({
        value: s.slug,
        label: `[${s.layer}] ${s.name} (${s.slug})`,
      })),
      required: false,
    }),
  );

  return {
    projectName,
    scale,
    stacks: resolveSelectedStacks(availableStacks, chosenSlugs),
  };
}

export async function executeInit(
  projectNameArg: string | undefined,
  options: InitCommandOptions,
  globals: GlobalCliOptions,
  deps: InitExecutionDeps = {},
): Promise<void> {
  const printer = createPrinter(globals);
  const config = resolveCliConfig({ apiUrl: globals.apiUrl });
  const baseDir = path.resolve(deps.cwd ?? process.cwd());
  const interactive =
    !globals.json && !globals.yes && globals.input !== false && process.stdout.isTTY !== false;

  let generatedEnv: string | undefined;
  let requestedSlugs: string[] = options.stack
    ? options.stack
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  let scale = options.scale;

  if (options.preset) {
    const client = new ApiClient({
      apiUrl: config.apiUrl,
      homeDir: config.homeDir,
      fetchImpl: deps.fetchImpl,
    });
    const preset = await client.get<PresetResponse>(
      `/api/v1/presets/${encodeURIComponent(options.preset)}`,
      { requiresAuth: true },
    );
    requestedSlugs = parseSlugsFromPreset(preset.selectedLayersJson);
    scale = scale ?? preset.scale;
    if (typeof preset.generatedEnv === 'string') {
      generatedEnv = preset.generatedEnv;
    }
  }

  const { stacks: availableStacks, source: registrySource } = await loadAvailableStacks({
    apiUrl: config.apiUrl,
    homeDir: config.homeDir,
    cacheDir: config.cacheDir,
    fetchImpl: deps.fetchImpl,
    onOfflineFallback: (reason) => {
      printer.warn(`Offline mode (${reason}); using cached registry.`);
    },
  });

  let projectName = projectNameArg?.trim() || 'allaboutit-app';
  let selectedStacks: StackDescriptor[] = [];

  if (requestedSlugs.length > 0) {
    selectedStacks = resolveSelectedStacks(availableStacks, requestedSlugs);
  } else if (interactive) {
    const wizard = await runInteractiveWizard(projectNameArg, scale, availableStacks);
    projectName = wizard.projectName.trim();
    scale = wizard.scale;
    selectedStacks = wizard.stacks;
  }

  const targetDir = await assertSafeTargetDir(projectName, {
    baseDir,
    force: options.force,
  });

  const spin = interactive ? spinner() : null;
  const fetchedLayers: StitchLayer[] = [];

  for (const stack of selectedStacks) {
    spin?.start(`Fetching ${stack.layer} template (${stack.slug})...`);
    const layerDir = path.join(targetDir, 'layers', stack.layer);
    await fetchAndExtractTemplate({
      repoUrl: stack.repoUrl,
      targetDir: layerDir,
      baseDir: targetDir,
      expectedSha256: stack.expectedSha256,
      force: options.force,
      fetchImpl: deps.fetchImpl,
    });
    fetchedLayers.push(stack.layer);
    spin?.stop(`Staged ${stack.layer} (${stack.slug})`);
  }

  const stitchResult = await stitchWorkspace({
    projectDir: targetDir,
    projectName,
    layers: fetchedLayers,
    scale,
    generatedEnv,
  });

  let gitInitialized = false;
  if (options.git !== false) {
    try {
      await execFileAsync('git', ['init'], { cwd: targetDir });
      gitInitialized = true;
    } catch {
      printer.warn('Skipped `git init` (git binary unavailable).');
    }
  }

  const payload = {
    command: 'init',
    projectDir: targetDir,
    projectName,
    scale: scale ?? null,
    registrySource,
    layers: stitchResult.layers,
    generatedFiles: stitchResult.generatedFiles,
    gitInitialized,
  };

  if (globals.json) {
    printer.json({ success: true, data: payload });
    return;
  }

  if (interactive) {
    outro(`Initialized ${projectName} (${stitchResult.layers.join(', ') || 'base'})`);
  } else {
    printer.success(`Initialized ${projectName} at ${targetDir}`);
  }
}

export function createInitCommand(): Command {
  return new Command('init')
    .description('Initialize and stitch a multi-layer AllAboutIT project')
    .argument('[project-name]', 'Target project directory name')
    .option('--preset <id>', 'Initialize from a saved architecture preset UUID')
    .option('--scale <scale>', 'Target project scale (Solo, DAMH, DATN, Startup)')
    .option('--stack <slugs>', 'Comma-separated stack slugs from the active registry')
    .option('--force', 'Allow writing into a non-empty target directory', false)
    .option('--no-git', 'Skip running git init in the generated project')
    .action(async (projectName: string | undefined, options: InitCommandOptions, cmd: Command) => {
      const globals = cmd.optsWithGlobals<GlobalCliOptions>();
      await executeInit(projectName, options, globals);
    });
}
