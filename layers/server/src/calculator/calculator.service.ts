import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { type TechStack, TemplateStatus } from '@prisma/client';
import type {
  ParsedCalculatorRule,
  ParsedNoteData,
  ParsedTutorialRule,
  ValidatedCombination,
} from '../cms/cms.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService } from '../redis/redis.service.js';
import { FORBIDDEN_STACK_PORTS, STACK_LAYER_PORTS, type StackLayer } from '../stacks/stacks.constants.js';
import {
  CALCULATOR_ESTIMATE_TTL_SECONDS,
  type CalculatorScale,
  COMPACT_SCALES,
  LOCKED_ENV_PORTS,
  RESERVED_HEAVY_LAYERS,
  SINGLETON_CONFLICT_LAYERS,
  TRAFFIC_COST_TABLE,
  type TrafficTier,
} from './calculator.constants.js';
import type {
  ActiveRegistryResponse,
  CombinationMatch,
  CompatibilityIssue,
  CompatibilityReport,
  EstimateArchitectureResult,
  InfrastructureContainer,
  InfrastructureEstimate,
  OverEngineeringWarning,
  RecommendedStackItem,
} from './calculator.types.js';
import type { EstimateArchitectureDto, QueryCombinationsDto } from './dto/calculator.dto.js';

interface CachedRegistryShape {
  versionHash?: string;
  syncedAt?: string;
  generatedAt?: string;
  combinations?: ValidatedCombination[];
  note?: ParsedNoteData;
  notes?: ParsedNoteData;
  tutorial?: ParsedTutorialRule[];
  calculator?: ParsedCalculatorRule[];
}

function emptyRegistryResponse(): ActiveRegistryResponse {
  return {
    versionHash: null,
    syncedAt: null,
    combinations: [],
    notes: { colors: [], terms: [] },
    tutorial: [],
    calculator: [],
  };
}

function isTruthyScaleFlag(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && !['false', 'no', '0', '-', 'n/a'].includes(normalized);
}

function matchesCombinationScale(combo: ValidatedCombination, scale: CalculatorScale): boolean {
  const scaleText = (combo.scale ?? '').toLowerCase();
  if (scale === 'Start Up') {
    return (
      isTruthyScaleFlag(combo.startUp) ||
      scaleText.includes('start up') ||
      scaleText.includes('startup')
    );
  }
  if (scale === 'ĐATN') {
    return (
      isTruthyScaleFlag(combo.datn) ||
      scaleText.includes('đatn') ||
      scaleText.includes('datn')
    );
  }
  if (scale === 'ĐAMH') {
    return (
      isTruthyScaleFlag(combo.damh) ||
      scaleText.includes('đamh') ||
      scaleText.includes('damh')
    );
  }
  return scaleText.includes('solo') || isTruthyScaleFlag(combo.damh);
}

function toRecommendedStackItem(stack: TechStack): RecommendedStackItem {
  return {
    slug: stack.slug,
    layer: stack.layer,
    name: stack.name,
    language: stack.language,
    defaultPort: stack.defaultPort,
    ratingScore: stack.ratingScore,
    archType: stack.archType,
  };
}

@Injectable()
export class CalculatorService {
  private readonly logger = new Logger(CalculatorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getActiveRegistry(): Promise<ActiveRegistryResponse> {
    const cached = await this.readRegistryFromCache();
    if (cached) {
      return this.formatRegistryResponse(cached, cached.syncedAt ?? cached.generatedAt ?? null);
    }

    const snapshot = await this.prisma.registrySnapshot.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!snapshot) {
      return emptyRegistryResponse();
    }

    const raw = (snapshot.rawPayloadJson ?? {}) as CachedRegistryShape;
    const syncedAt = raw.generatedAt ?? snapshot.createdAt.toISOString();
    const cachePayload: CachedRegistryShape & Record<string, unknown> = {
      ...(snapshot.rawPayloadJson as Record<string, unknown>),
      versionHash: snapshot.versionHash,
      snapshotId: snapshot.id,
      syncedAt,
    };

    await this.writeRegistryToCache(cachePayload);
    return this.formatRegistryResponse({ ...raw, versionHash: snapshot.versionHash }, syncedAt);
  }

  async getCombinations(query: QueryCombinationsDto): Promise<ValidatedCombination[]> {
    const registry = await this.getActiveRegistry();
    const fieldFilter = query.field?.trim().toLowerCase();
    const searchFilter = query.search?.trim().toLowerCase();

    return registry.combinations.filter((combo) => {
      if (fieldFilter && !combo.field.toLowerCase().includes(fieldFilter)) {
        return false;
      }
      if (query.scale && !matchesCombinationScale(combo, query.scale)) {
        return false;
      }
      if (searchFilter) {
        const haystack = [combo.name, combo.explain ?? '', combo.formula ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchFilter)) {
          return false;
        }
      }
      return true;
    });
  }

  async estimate(dto: EstimateArchitectureDto): Promise<EstimateArchitectureResult> {
    const scale = dto.scale;
    const field = dto.field?.trim() || null;
    const domain = dto.domain?.trim() || null;
    const trafficTier: TrafficTier = dto.trafficTier ?? 'low';
    const normalizedSlugs = Array.from(
      new Set((dto.stackSlugs ?? []).map((slug) => slug.trim().toLowerCase()).filter(Boolean)),
    ).sort();

    const cacheKey = this.buildEstimateCacheKey({
      scale,
      field: field?.toLowerCase() ?? null,
      domain: domain?.toLowerCase() ?? null,
      trafficTier,
      stackSlugs: normalizedSlugs,
    });

    const cached = await this.readEstimateFromCache(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const selectedStacks = await this.resolveSelectedStacks(normalizedSlugs);
    const compatibility = this.evaluateCompatibility(selectedStacks);
    const overEngineeringWarnings = this.evaluateOverEngineering(scale, selectedStacks);
    const [recommendedCombinations, recommendedStacks] = await Promise.all([
      this.recommendCombinations(scale, field, selectedStacks),
      this.recommendStacks(scale, selectedStacks),
    ]);

    const infrastructureEstimate = this.buildInfrastructureEstimate(
      scale,
      selectedStacks,
      trafficTier,
    );

    const cliSlugs =
      selectedStacks.length > 0
        ? selectedStacks.map((stack) => stack.slug)
        : recommendedStacks.map((stack) => stack.slug);
    const stackArg = cliSlugs.length > 0 ? ` --stack ${cliSlugs.join(',')}` : '';
    const cliCommand = `npx allaboutit init --name my-allaboutit-app --scale "${scale}"${stackArg}`;

    const result: EstimateArchitectureResult = {
      scale,
      field,
      domain,
      trafficTier,
      selectedStacks: selectedStacks.map(toRecommendedStackItem),
      compatibility,
      overEngineeringWarnings,
      recommendedCombinations,
      recommendedStacks,
      infrastructureEstimate,
      cliCommand,
      cached: false,
    };

    await this.writeEstimateToCache(cacheKey, result);
    return result;
  }

  private async resolveSelectedStacks(normalizedSlugs: string[]): Promise<TechStack[]> {
    if (normalizedSlugs.length === 0) {
      return [];
    }

    const foundStacks = await this.prisma.techStack.findMany({
      where: {
        slug: { in: normalizedSlugs },
        isActive: true,
      },
    });

    const foundMap = new Map(foundStacks.map((stack) => [stack.slug, stack]));
    const invalidSlugs = normalizedSlugs.filter((slug) => !foundMap.has(slug));
    if (invalidSlugs.length > 0) {
      throw new BadRequestException({
        message: `Invalid or inactive tech stack slugs: ${invalidSlugs.join(', ')}`,
        invalidSlugs,
      });
    }

    return normalizedSlugs
      .map((slug) => foundMap.get(slug))
      .filter((stack): stack is TechStack => stack !== undefined);
  }

  private evaluateCompatibility(stacks: TechStack[]): CompatibilityReport {
    const conflicts: CompatibilityIssue[] = [];
    const warnings: CompatibilityIssue[] = [];
    let score = 100;

    const byLayer = new Map<string, TechStack[]>();
    for (const stack of stacks) {
      const layer = stack.layer.toLowerCase();
      const list = byLayer.get(layer) ?? [];
      list.push(stack);
      byLayer.set(layer, list);
    }

    for (const [layer, layerStacks] of byLayer.entries()) {
      if (SINGLETON_CONFLICT_LAYERS.has(layer) && layerStacks.length > 1) {
        conflicts.push({
          code: 'DUPLICATE_LAYER',
          severity: 'error',
          layer,
          slugs: layerStacks.map((s) => s.slug),
          message: `Multiple stacks selected for layer "${layer}" (${layerStacks.map((s) => s.name).join(', ')}). Keep one primary stack per core layer.`,
        });
        score -= 25 * (layerStacks.length - 1);
      }
    }

    if (byLayer.has('ai') && !byLayer.has('server')) {
      warnings.push({
        code: 'AI_WITHOUT_SERVER',
        severity: 'warning',
        layer: 'ai',
        message:
          'AI Copilot (:3100) requires Server Core API (:3000) for JWT authentication, daily Redis quota enforcement, and SSE proxying.',
      });
      score -= 15;
    }

    for (const stack of stacks) {
      const layer = stack.layer.toLowerCase() as StackLayer;
      if (stack.defaultPort !== null) {
        if (FORBIDDEN_STACK_PORTS.has(stack.defaultPort)) {
          conflicts.push({
            code: 'FORBIDDEN_INTERNAL_PORT',
            severity: 'error',
            layer,
            slugs: [stack.slug],
            message: `Stack "${stack.slug}" uses internal data port ${stack.defaultPort} (reserved for PostgreSQL/Redis).`,
          });
          score -= 30;
        } else {
          const lockedPort = STACK_LAYER_PORTS[layer];
          if (lockedPort !== undefined && lockedPort !== null && stack.defaultPort !== lockedPort) {
            conflicts.push({
              code: 'PORT_MISMATCH',
              severity: 'error',
              layer,
              slugs: [stack.slug],
              message: `Stack "${stack.slug}" port ${stack.defaultPort} violates locked port ${lockedPort} for layer "${layer}".`,
            });
            score -= 20;
          }
        }
      }

      if (stack.isStale) {
        warnings.push({
          code: 'STALE_TEMPLATE',
          severity: 'warning',
          layer,
          slugs: [stack.slug],
          message: `Template "${stack.name}" (${stack.slug}) has not been updated recently (isStale=true).`,
        });
        score -= 5;
      }
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      conflicts,
      warnings,
    };
  }

  private evaluateOverEngineering(
    scale: CalculatorScale,
    stacks: TechStack[],
  ): OverEngineeringWarning[] {
    if (!COMPACT_SCALES.has(scale)) {
      return [];
    }

    const warnings: OverEngineeringWarning[] = [];
    const distinctLayers = new Set(stacks.map((stack) => stack.layer.toLowerCase()));
    const serverStacks = stacks.filter((stack) => stack.layer.toLowerCase() === 'server');

    if (distinctLayers.size > 3) {
      warnings.push({
        code: 'OVER_ENGINEERING_TOO_MANY_LAYERS',
        severity: 'warning',
        message: `Scale "${scale}" selected ${distinctLayers.size} distinct layers (> 3), which introduces unnecessary operational complexity.`,
        suggestion:
          'Prefer a lean Modular Monolith (Client :5000 + Server :3000 + PostgreSQL :5432).',
      });
    }

    if (serverStacks.length > 1) {
      warnings.push({
        code: 'OVER_ENGINEERING_MULTIPLE_BACKENDS',
        severity: 'warning',
        message: `Scale "${scale}" selected ${serverStacks.length} backend frameworks (${serverStacks.map((s) => s.name).join(', ')}).`,
        suggestion: 'Consolidate into a single Modular Monolith Server (:3000).',
      });
    }

    const heavySelected = stacks.filter((stack) =>
      RESERVED_HEAVY_LAYERS.has(stack.layer.toLowerCase()),
    );
    if (heavySelected.length > 0) {
      const layerLabels = Array.from(
        new Set(
          heavySelected.map((stack) => {
            const port = LOCKED_ENV_PORTS[`${stack.layer.toUpperCase()}_PORT` as keyof typeof LOCKED_ENV_PORTS];
            return port ? `${stack.layer} :${port}` : stack.layer;
          }),
        ),
      );
      warnings.push({
        code: 'OVER_ENGINEERING_HEAVY_RESERVED_LAYERS',
        severity: 'warning',
        message: `Scale "${scale}" includes heavy/reserved layers (${layerLabels.join(', ')}) intended for v_0.1.0+ or larger teams.`,
        suggestion:
          'Start with Client (:5000) + Server (:3000) + PostgreSQL (:5432) and defer reserved layers until validated.',
      });
    }

    return warnings;
  }

  private async recommendCombinations(
    scale: CalculatorScale,
    field: string | null,
    selectedStacks: TechStack[],
  ): Promise<CombinationMatch[]> {
    const registry = await this.getActiveRegistry();
    if (registry.combinations.length === 0) {
      return [];
    }

    const normalizedField = field?.toLowerCase() ?? null;
    const stackKeywords = selectedStacks.map((s) => s.name.toLowerCase());

    return registry.combinations
      .map((combo): CombinationMatch => {
        let matchScore = 0;
        if (matchesCombinationScale(combo, scale)) {
          matchScore += 40;
        }
        if (normalizedField && combo.field.toLowerCase().includes(normalizedField)) {
          matchScore += 35;
        }
        const formulaText = `${combo.name} ${combo.formula ?? ''} ${combo.explain ?? ''}`.toLowerCase();
        for (const keyword of stackKeywords) {
          if (formulaText.includes(keyword)) {
            matchScore += 15;
          }
        }
        return { ...combo, matchScore };
      })
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 3);
  }

  private async recommendStacks(
    scale: CalculatorScale,
    selectedStacks: TechStack[],
  ): Promise<RecommendedStackItem[]> {
    const targetLayers = COMPACT_SCALES.has(scale)
      ? ['client', 'server']
      : ['client', 'server', 'ai'];
    const selectedLayers = new Set(selectedStacks.map((s) => s.layer.toLowerCase()));
    const missingLayers = targetLayers.filter((layer) => !selectedLayers.has(layer));
    const layersToPick = selectedStacks.length === 0 ? targetLayers : missingLayers;

    if (layersToPick.length === 0) {
      return [];
    }

    const candidates = await this.prisma.techStack.findMany({
      where: {
        layer: { in: layersToPick },
        isActive: true,
        status: TemplateStatus.APPROVED,
      },
      orderBy: [{ ratingScore: 'desc' }, { name: 'asc' }],
    });

    const topByLayer = new Map<string, TechStack>();
    for (const candidate of candidates) {
      const layer = candidate.layer.toLowerCase();
      if (!topByLayer.has(layer)) {
        topByLayer.set(layer, candidate);
      }
    }

    return layersToPick
      .map((layer) => topByLayer.get(layer))
      .filter((stack): stack is TechStack => stack !== undefined)
      .map(toRecommendedStackItem);
  }

  private buildInfrastructureEstimate(
    scale: CalculatorScale,
    selectedStacks: TechStack[],
    trafficTier: TrafficTier,
  ): InfrastructureEstimate {
    const activeLayers = new Set(selectedStacks.map((s) => s.layer.toLowerCase()));
    if (activeLayers.size === 0) {
      activeLayers.add('client');
      activeLayers.add('server');
      if (!COMPACT_SCALES.has(scale)) {
        activeLayers.add('ai');
      }
    }

    const isCompact =
      COMPACT_SCALES.has(scale) &&
      !activeLayers.has('ai') &&
      !Array.from(activeLayers).some((layer) => RESERVED_HEAVY_LAYERS.has(layer));

    const containers: InfrastructureContainer[] = [];
    if (!isCompact) {
      containers.push({
        name: 'caddy',
        layer: 'gateway',
        port: LOCKED_ENV_PORTS.GATEWAY_HTTP_PORT,
        role: 'Reverse Proxy & TLS Edge (:80/:443)',
      });
    }

    for (const layer of Array.from(activeLayers).sort()) {
      const lockedPort = STACK_LAYER_PORTS[layer as StackLayer] ?? null;
      containers.push({
        name: layer === 'client' ? 'cl_user' : layer,
        layer,
        port: lockedPort,
        role: `${layer.toUpperCase()} service`,
      });
    }

    containers.push({
      name: 'postgres',
      layer: 'data',
      port: LOCKED_ENV_PORTS.POSTGRES_PORT,
      role: 'PostgreSQL + pgvector (data_net internal)',
    });

    if (!isCompact || activeLayers.has('ai')) {
      containers.push({
        name: 'redis',
        layer: 'cache',
        port: LOCKED_ENV_PORTS.REDIS_PORT,
        role: 'Redis Cache & Rate Limit (data_net internal)',
      });
    }

    const tierConfig = TRAFFIC_COST_TABLE[trafficTier];
    const billableContainers = Math.max(1, containers.length - 1);
    const min = tierConfig.baseMin + billableContainers * tierConfig.perContainerMin;
    const max = tierConfig.baseMax + billableContainers * tierConfig.perContainerMax;

    const envPreview: Record<string, string> = {
      CL_USER_PORT: String(LOCKED_ENV_PORTS.CL_USER_PORT),
      SERVER_PORT: String(LOCKED_ENV_PORTS.SERVER_PORT),
      POSTGRES_PORT: String(LOCKED_ENV_PORTS.POSTGRES_PORT),
      REDIS_PORT: String(LOCKED_ENV_PORTS.REDIS_PORT),
    };

    if (activeLayers.has('ai') || !COMPACT_SCALES.has(scale)) {
      envPreview.AI_PORT = String(LOCKED_ENV_PORTS.AI_PORT);
    }
    if (!isCompact) {
      envPreview.GATEWAY_HTTP_PORT = String(LOCKED_ENV_PORTS.GATEWAY_HTTP_PORT);
      envPreview.GATEWAY_HTTPS_PORT = String(LOCKED_ENV_PORTS.GATEWAY_HTTPS_PORT);
    }
    if (activeLayers.has('desktop')) {
      envPreview.DESKTOP_PORT = String(LOCKED_ENV_PORTS.DESKTOP_PORT);
    }
    if (activeLayers.has('mobile')) {
      envPreview.MOBILE_PORT = String(LOCKED_ENV_PORTS.MOBILE_PORT);
    }
    if (activeLayers.has('blockchain')) {
      envPreview.BLOCKCHAIN_PORT = String(LOCKED_ENV_PORTS.BLOCKCHAIN_PORT);
    }

    const architecturePattern = isCompact
      ? 'Modular Monolith (Client :5000 + Server :3000 + PostgreSQL :5432)'
      : `Caddy Edge (:80/443) + Core Services (${activeLayers.has('ai') ? 'Client :5000, Server :3000, AI :3100' : 'Client :5000, Server :3000'}) + PostgreSQL (:5432) + Redis (:6379)`;

    return {
      architecturePattern,
      containers,
      estimatedMonthlyCostUsd: { min, max },
      recommendedHosting: tierConfig.hosting,
      envPreview,
    };
  }

  private formatRegistryResponse(
    raw: CachedRegistryShape,
    syncedAt: string | null,
  ): ActiveRegistryResponse {
    return {
      versionHash: raw.versionHash ?? null,
      syncedAt,
      combinations: Array.isArray(raw.combinations) ? raw.combinations : [],
      notes: raw.notes ?? raw.note ?? { colors: [], terms: [] },
      tutorial: Array.isArray(raw.tutorial) ? raw.tutorial : [],
      calculator: Array.isArray(raw.calculator) ? raw.calculator : [],
    };
  }

  private buildEstimateCacheKey(canonicalInput: Record<string, unknown>): string {
    const hash = createHash('sha256').update(JSON.stringify(canonicalInput)).digest('hex');
    return `${REDIS_CACHE_KEYS.CALCULATOR_ESTIMATE_PREFIX}${hash}`;
  }

  private async readRegistryFromCache(): Promise<CachedRegistryShape | null> {
    try {
      return await this.redisService.getJson<CachedRegistryShape>(
        REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis read failed for ${REDIS_CACHE_KEYS.REGISTRY_ACTIVE}: ${reason}`);
      return null;
    }
  }

  private async writeRegistryToCache(payload: Record<string, unknown>): Promise<void> {
    try {
      await this.redisService.setJson(REDIS_CACHE_KEYS.REGISTRY_ACTIVE, payload);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis warm-up failed for ${REDIS_CACHE_KEYS.REGISTRY_ACTIVE}: ${reason}`);
    }
  }

  private async readEstimateFromCache(key: string): Promise<EstimateArchitectureResult | null> {
    try {
      return await this.redisService.getJson<EstimateArchitectureResult>(key);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis read failed for ${key}: ${reason}`);
      return null;
    }
  }

  private async writeEstimateToCache(
    key: string,
    result: EstimateArchitectureResult,
  ): Promise<void> {
    try {
      await this.redisService.setJson(key, result, CALCULATOR_ESTIMATE_TTL_SECONDS);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis write failed for ${key}: ${reason}`);
    }
  }
}
