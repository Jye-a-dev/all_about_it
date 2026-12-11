import { ApiClient } from './api-client.js';
import { fetchRegistryWithCache, type RegistryFetchSource } from './registry-cache.js';
import type { StitchLayer } from './stitcher.js';

export interface StackDescriptor {
  slug: string;
  layer: StitchLayer;
  name: string;
  repoUrl: string;
  expectedSha256?: string;
}

const VALID_STITCH_LAYERS = new Set<StitchLayer>(['client', 'server', 'ai', 'cli']);

function isStitchLayer(value: unknown): value is StitchLayer {
  return typeof value === 'string' && VALID_STITCH_LAYERS.has(value.toLowerCase() as StitchLayer);
}

function parseStackItem(raw: unknown): StackDescriptor | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const slug = typeof obj.slug === 'string' ? obj.slug.trim() : '';
  const layerRaw = typeof obj.layer === 'string' ? obj.layer.trim().toLowerCase() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : slug;
  const repoUrl = typeof obj.repoUrl === 'string' ? obj.repoUrl.trim() : '';
  const checksum =
    typeof obj.expectedSha256 === 'string'
      ? obj.expectedSha256
      : typeof obj.checksum === 'string'
        ? obj.checksum
        : undefined;

  if (!slug || !isStitchLayer(layerRaw) || !repoUrl) {
    return null;
  }

  return {
    slug,
    layer: layerRaw,
    name,
    repoUrl,
    ...(checksum ? { expectedSha256: checksum } : {}),
  };
}

export function extractStacksFromRegistry(registry: Record<string, unknown>): StackDescriptor[] {
  const result = new Map<string, StackDescriptor>();

  if (Array.isArray(registry.stacks)) {
    for (const item of registry.stacks) {
      const parsed = parseStackItem(item);
      if (parsed) {
        result.set(parsed.slug, parsed);
      }
    }
  }

  if (Array.isArray(registry.combinations)) {
    for (const combo of registry.combinations) {
      if (typeof combo !== 'object' || combo === null) continue;
      const comboObj = combo as Record<string, unknown>;
      if (Array.isArray(comboObj.stacks)) {
        for (const item of comboObj.stacks) {
          const parsed = parseStackItem(item);
          if (parsed) {
            result.set(parsed.slug, parsed);
          }
        }
      }
    }
  }

  return [...result.values()];
}

export async function loadAvailableStacks(options: {
  apiUrl: string;
  homeDir: string;
  cacheDir?: string;
  layer?: StitchLayer;
  fetchImpl?: typeof fetch;
  onOfflineFallback?: (reason: string) => void;
}): Promise<{ stacks: StackDescriptor[]; source: RegistryFetchSource | 'stacks-api' }> {
  const client = new ApiClient({
    apiUrl: options.apiUrl,
    homeDir: options.homeDir,
    fetchImpl: options.fetchImpl,
  });

  // Try registry cache first (supports ETag + offline fallback)
  let registryStacks: StackDescriptor[] = [];
  let source: RegistryFetchSource | 'stacks-api' = 'network';

  try {
    const regResult = await fetchRegistryWithCache({
      apiUrl: options.apiUrl,
      homeDir: options.homeDir,
      cacheDir: options.cacheDir,
      fetchImpl: options.fetchImpl,
      onOfflineFallback: (reason) => options.onOfflineFallback?.(reason),
    });
    source = regResult.source;
    registryStacks = extractStacksFromRegistry(regResult.registry);
  } catch {
    // Fall through to /api/v1/stacks if registry endpoint is unavailable and no cache exists
  }

  if (registryStacks.length === 0 && source !== 'offline-fallback') {
    const query = options.layer ? `?layer=${encodeURIComponent(options.layer)}&limit=100` : '?limit=100';
    try {
      const stacksPayload = await client.get<unknown>(`/api/v1/stacks${query}`);
      const items = Array.isArray(stacksPayload)
        ? stacksPayload
        : typeof stacksPayload === 'object' &&
            stacksPayload !== null &&
            Array.isArray((stacksPayload as { items?: unknown }).items)
          ? (stacksPayload as { items: unknown[] }).items
          : [];

      const parsed = items
        .map(parseStackItem)
        .filter((item): item is StackDescriptor => item !== null);
      if (parsed.length > 0) {
        registryStacks = parsed;
        source = 'stacks-api';
      }
    } catch {
      // Keep empty list if both endpoints are unreachable
    }
  }

  const filtered = options.layer
    ? registryStacks.filter((s) => s.layer === options.layer)
    : registryStacks;

  return { stacks: filtered, source };
}
