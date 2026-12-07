import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { type Prisma, type TechStack, TemplateStatus } from '@prisma/client';
import { toKebabCase } from '../cms/cms-validator.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService } from '../redis/redis.service.js';
import type { CreateTechStackDto, QueryTechStacksDto, UpdateTechStackDto } from './dto/stacks.dto.js';
import {
  FORBIDDEN_STACK_PORTS,
  STACK_LAYER_PORTS,
  type StackLayer,
} from './stacks.constants.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PaginatedStacksResult {
  items: TechStack[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class StacksService {
  private readonly logger = new Logger(StacksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async findAll(query: QueryTechStacksDto): Promise<PaginatedStacksResult> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 100);
    const hasFilter = Boolean(
      query.layer || query.search || query.byColor || query.scale || query.status,
    );

    if (!hasFilter && page === 1) {
      const cached = await this.readApprovedFromCache();
      if (cached !== null) {
        return {
          items: cached.slice(0, limit),
          meta: {
            page,
            limit,
            total: cached.length,
            totalPages: Math.max(1, Math.ceil(cached.length / limit)),
          },
        };
      }
    }

    const where: Prisma.TechStackWhereInput = {};
    if (query.status) {
      where.status = query.status;
    } else {
      where.isActive = true;
      where.status = TemplateStatus.APPROVED;
    }

    if (query.layer) {
      where.layer = query.layer.trim().toLowerCase();
    }

    if (query.byColor) {
      where.byColor = { equals: query.byColor.trim(), mode: 'insensitive' };
    }

    if (query.scale) {
      where.scaleTags = { has: query.scale.trim() };
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { slug: { contains: term, mode: 'insensitive' } },
        { language: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.techStack.findMany({
        where,
        orderBy: [{ layer: 'asc' }, { ratingScore: 'desc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.techStack.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOne(idOrSlug: string): Promise<TechStack> {
    const key = idOrSlug.trim();
    const stack = UUID_REGEX.test(key)
      ? await this.prisma.techStack.findFirst({
          where: { OR: [{ id: key }, { slug: key }] },
        })
      : await this.prisma.techStack.findUnique({
          where: { slug: key },
        });

    if (!stack) {
      throw new NotFoundException(`TechStack "${idOrSlug}" not found`);
    }

    return stack;
  }

  async create(dto: CreateTechStackDto): Promise<TechStack> {
    const layer = dto.layer.trim().toLowerCase() as StackLayer;
    this.validateLayerPort(layer, dto.defaultPort);

    const slug = dto.slug ? toKebabCase(dto.slug) : toKebabCase(`${layer}-${dto.name}`);
    if (!slug) {
      throw new BadRequestException('Unable to derive a valid kebab-case slug');
    }

    const existing = await this.prisma.techStack.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`TechStack with slug "${slug}" already exists`);
    }

    const created = await this.prisma.techStack.create({
      data: {
        slug,
        layer,
        name: dto.name.trim(),
        language: dto.language ?? null,
        repoUrl: dto.repoUrl ?? null,
        defaultPort: dto.defaultPort ?? STACK_LAYER_PORTS[layer] ?? null,
        byColor: dto.byColor ?? null,
        archType: dto.archType ?? null,
        scaleTags: dto.scaleTags ?? [],
        ratingScore: dto.ratingScore ?? 0,
        status: dto.status ?? TemplateStatus.APPROVED,
        isActive: dto.isActive ?? true,
      },
    });

    await this.invalidateCaches();
    return created;
  }

  async update(id: string, dto: UpdateTechStackDto): Promise<TechStack> {
    const existing = await this.prisma.techStack.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`TechStack "${id}" not found`);
    }

    const effectiveLayer = (dto.layer ?? existing.layer).trim().toLowerCase() as StackLayer;
    if (dto.defaultPort !== undefined) {
      this.validateLayerPort(effectiveLayer, dto.defaultPort);
    } else if (dto.layer !== undefined && existing.defaultPort !== null) {
      this.validateLayerPort(effectiveLayer, existing.defaultPort);
    }

    let nextSlug = existing.slug;
    if (dto.slug !== undefined) {
      const normalizedSlug = toKebabCase(dto.slug);
      if (!normalizedSlug) {
        throw new BadRequestException('Invalid kebab-case slug');
      }
      if (normalizedSlug !== existing.slug) {
        const duplicate = await this.prisma.techStack.findUnique({
          where: { slug: normalizedSlug },
        });
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(`TechStack with slug "${normalizedSlug}" already exists`);
        }
      }
      nextSlug = normalizedSlug;
    }

    const updated = await this.prisma.techStack.update({
      where: { id },
      data: {
        slug: nextSlug,
        ...(dto.layer !== undefined ? { layer: effectiveLayer } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.language !== undefined ? { language: dto.language } : {}),
        ...(dto.repoUrl !== undefined ? { repoUrl: dto.repoUrl } : {}),
        ...(dto.defaultPort !== undefined ? { defaultPort: dto.defaultPort } : {}),
        ...(dto.byColor !== undefined ? { byColor: dto.byColor } : {}),
        ...(dto.archType !== undefined ? { archType: dto.archType } : {}),
        ...(dto.scaleTags !== undefined ? { scaleTags: dto.scaleTags } : {}),
        ...(dto.ratingScore !== undefined ? { ratingScore: dto.ratingScore } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.invalidateCaches();
    return updated;
  }

  async softDelete(id: string): Promise<TechStack> {
    const existing = await this.prisma.techStack.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`TechStack "${id}" not found`);
    }

    const archived = await this.prisma.techStack.update({
      where: { id },
      data: {
        isActive: false,
        status: TemplateStatus.ARCHIVED,
      },
    });

    await this.invalidateCaches();
    return archived;
  }

  private validateLayerPort(layer: StackLayer, defaultPort?: number | null): void {
    if (defaultPort === undefined || defaultPort === null) {
      return;
    }

    if (FORBIDDEN_STACK_PORTS.has(defaultPort)) {
      throw new BadRequestException(
        `Port ${defaultPort} is reserved for internal data services (PostgreSQL/Redis) and cannot be assigned to a stack`,
      );
    }

    const expectedPort = STACK_LAYER_PORTS[layer];
    if (expectedPort !== null && defaultPort !== expectedPort) {
      throw new BadRequestException(
        `Layer "${layer}" requires locked port ${expectedPort}, received ${defaultPort}`,
      );
    }
  }

  private async readApprovedFromCache(): Promise<TechStack[] | null> {
    try {
      const templates = await this.redisService.getJson<TechStack[]>(
        REDIS_CACHE_KEYS.TEMPLATES_APPROVED,
      );
      if (Array.isArray(templates)) {
        return templates;
      }

      const registry = await this.redisService.getJson<{ techStacks?: TechStack[] }>(
        REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
      );
      if (registry && Array.isArray(registry.techStacks)) {
        return registry.techStacks;
      }
      return null;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis read failed for stacks cache (falling back to DB): ${reason}`);
      return null;
    }
  }

  private async invalidateCaches(): Promise<void> {
    try {
      await Promise.all([
        this.redisService.del(
          REDIS_CACHE_KEYS.TEMPLATES_APPROVED,
          REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
        ),
        this.redisService.delByPrefix?.(REDIS_CACHE_KEYS.CALCULATOR_ESTIMATE_PREFIX),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis cache invalidation failed (non-fatal): ${reason}`);
    }
  }
}
