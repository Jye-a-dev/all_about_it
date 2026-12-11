import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { type Prisma, type TechStack, TemplateStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService } from '../redis/redis.service.js';
import type { QueryTechStacksDto, UpdateStackDetailDto } from './dto/stacks.dto.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SHEETS_LOCKED_MESSAGE =
  'Danh mục Framework được quản lý tập trung trong Google Sheets. Không thể tạo mới hoặc xóa trên Web.';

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

  create(): Promise<TechStack> {
    return Promise.reject(new ForbiddenException(SHEETS_LOCKED_MESSAGE));
  }

  async update(id: string, dto: UpdateStackDetailDto): Promise<TechStack> {
    const existing = await this.prisma.techStack.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`TechStack "${id}" not found`);
    }

    const updated = await this.prisma.techStack.update({
      where: { id },
      data: {
        ...(dto.architectureOverview !== undefined
          ? {
              architectureOverview:
                dto.architectureOverview === null
                  ? null
                  : dto.architectureOverview.trim() || null,
            }
          : {}),
        ...(dto.whenToUse !== undefined
          ? { whenToUse: dto.whenToUse === null ? null : dto.whenToUse.trim() || null }
          : {}),
        ...(dto.whenToAvoid !== undefined
          ? { whenToAvoid: dto.whenToAvoid === null ? null : dto.whenToAvoid.trim() || null }
          : {}),
        ...(dto.detailNotes !== undefined
          ? { detailNotes: dto.detailNotes === null ? null : dto.detailNotes.trim() || null }
          : {}),
        isAdminEdited: true,
      },
    });

    await this.invalidateCaches();
    return updated;
  }

  softDelete(): Promise<TechStack> {
    return Promise.reject(new ForbiddenException(SHEETS_LOCKED_MESSAGE));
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
