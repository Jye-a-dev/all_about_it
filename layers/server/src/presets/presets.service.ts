import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Preset, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { assertOwnership } from '../auth/helpers/ownership.helper.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { VALID_STACK_LAYERS } from '../stacks/stacks.constants.js';
import type { CreatePresetDto, QueryPresetsDto, UpdatePresetDto } from './dto/presets.dto.js';
import {
  DANGEROUS_ENV_KEYS,
  LOCKED_ENV_PORTS,
  RESERVED_LAYER_ENV_VARS,
} from './presets.constants.js';

const VALID_LAYER_SET = new Set<string>(VALID_STACK_LAYERS);

@Injectable()
export class PresetsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForUser(user: AuthenticatedUser, query: QueryPresetsDto): Promise<Preset[]> {
    const where: Prisma.PresetWhereInput = {
      ownerId: user.id,
    };

    if (query.scale) {
      where.scale = query.scale.trim();
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { field: { contains: term, mode: 'insensitive' } },
        { domain: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.preset.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOneForUser(id: string, user: AuthenticatedUser): Promise<Preset> {
    const preset = await this.prisma.preset.findUnique({ where: { id } });
    if (!preset) {
      throw new NotFoundException(`Preset "${id}" not found`);
    }

    assertOwnership(preset.ownerId, user, false);
    return preset;
  }

  async create(user: AuthenticatedUser, dto: CreatePresetDto): Promise<Preset> {
    const normalizedLayers = this.normalizeAndValidateLayersShape(dto.selectedLayersJson);
    await this.verifyActiveStackSlugs(normalizedLayers);

    const generatedEnv =
      dto.generatedEnv && dto.generatedEnv.trim().length > 0
        ? this.validateGeneratedEnv(dto.generatedEnv)
        : this.buildDefaultEnv(normalizedLayers);

    return this.prisma.preset.create({
      data: {
        ownerId: user.id,
        title: dto.title.trim(),
        field: dto.field ?? null,
        domain: dto.domain ?? null,
        scale: dto.scale.trim(),
        selectedLayersJson: normalizedLayers,
        generatedEnv,
      },
    });
  }

  async update(id: string, user: AuthenticatedUser, dto: UpdatePresetDto): Promise<Preset> {
    const existing = await this.prisma.preset.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Preset "${id}" not found`);
    }

    assertOwnership(existing.ownerId, user, false);

    let nextLayers: Record<string, string | string[]> | undefined;
    if (dto.selectedLayersJson !== undefined) {
      nextLayers = this.normalizeAndValidateLayersShape(dto.selectedLayersJson);
      await this.verifyActiveStackSlugs(nextLayers);
    }

    let nextEnv: string | undefined;
    if (dto.generatedEnv !== undefined) {
      nextEnv =
        dto.generatedEnv.trim().length > 0
          ? this.validateGeneratedEnv(dto.generatedEnv)
          : this.buildDefaultEnv(
              nextLayers ?? (existing.selectedLayersJson as Record<string, string | string[]>),
            );
    }

    return this.prisma.preset.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.field !== undefined ? { field: dto.field } : {}),
        ...(dto.domain !== undefined ? { domain: dto.domain } : {}),
        ...(dto.scale !== undefined ? { scale: dto.scale.trim() } : {}),
        ...(nextLayers !== undefined
          ? { selectedLayersJson: nextLayers }
          : {}),
        ...(nextEnv !== undefined ? { generatedEnv: nextEnv } : {}),
      },
    });
  }

  async remove(id: string, user: AuthenticatedUser): Promise<Preset> {
    const existing = await this.prisma.preset.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Preset "${id}" not found`);
    }

    assertOwnership(existing.ownerId, user, false);
    return this.prisma.preset.delete({ where: { id } });
  }

  private normalizeAndValidateLayersShape(
    raw: Record<string, unknown>,
  ): Record<string, string | string[]> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException('selectedLayersJson must be a non-empty layer map object');
    }

    const entries = Object.entries(raw);
    if (entries.length === 0) {
      throw new BadRequestException('selectedLayersJson must contain at least one layer');
    }

    const normalized: Record<string, string | string[]> = {};
    for (const [rawKey, value] of entries) {
      const layer = rawKey.trim().toLowerCase();
      if (!VALID_LAYER_SET.has(layer)) {
        throw new BadRequestException(`Invalid layer "${rawKey}" in selectedLayersJson`);
      }

      if (typeof value === 'string') {
        const slug = value.trim();
        if (!slug) {
          throw new BadRequestException(`Layer "${layer}" cannot have an empty stackSlug`);
        }
        normalized[layer] = slug;
      } else if (Array.isArray(value)) {
        if (value.length === 0) {
          throw new BadRequestException(`Layer "${layer}" cannot have an empty stackSlug array`);
        }
        const slugs: string[] = [];
        for (const item of value) {
          if (typeof item !== 'string' || item.trim().length === 0) {
            throw new BadRequestException(
              `Layer "${layer}" array must contain only non-empty stackSlug strings`,
            );
          }
          slugs.push(item.trim());
        }
        normalized[layer] = slugs;
      } else {
        throw new BadRequestException(
          `Layer "${layer}" must map to a stackSlug string or string[]`,
        );
      }
    }

    return normalized;
  }

  private async verifyActiveStackSlugs(
    layers: Record<string, string | string[]>,
  ): Promise<void> {
    const requestedSlugs = new Set<string>();
    for (const value of Object.values(layers)) {
      if (typeof value === 'string') {
        requestedSlugs.add(value);
      } else {
        for (const slug of value) {
          requestedSlugs.add(slug);
        }
      }
    }

    const slugList = Array.from(requestedSlugs);
    const foundStacks = await this.prisma.techStack.findMany({
      where: { slug: { in: slugList } },
      select: { slug: true, isActive: true },
    });

    const stackMap = new Map(foundStacks.map((stack) => [stack.slug, stack.isActive]));
    const invalidSlugs: string[] = [];

    for (const slug of slugList) {
      const isActive = stackMap.get(slug);
      if (isActive !== true) {
        invalidSlugs.push(slug);
      }
    }

    if (invalidSlugs.length > 0) {
      throw new UnprocessableEntityException(
        `Invalid or inactive stackSlug(s): ${invalidSlugs.join(', ')}`,
      );
    }
  }

  private validateGeneratedEnv(rawEnv: string): string {
    if (rawEnv.includes('\0')) {
      throw new BadRequestException('generatedEnv must not contain null bytes');
    }

    if (/\$\(/.test(rawEnv) || rawEnv.includes('`')) {
      throw new BadRequestException(
        'generatedEnv must not contain command substitution ($(...) or backticks)',
      );
    }

    const lines = rawEnv.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }

      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) {
        continue;
      }

      const rawKey = trimmed.slice(0, eqIndex).trim();
      const key = rawKey.replace(/^export\s+/i, '').trim();
      if (DANGEROUS_ENV_KEYS.has(key.toUpperCase())) {
        throw new BadRequestException(
          `generatedEnv contains forbidden execution variable "${key}"`,
        );
      }

      const value = trimmed.slice(eqIndex + 1).trim();

      const lockedPort = LOCKED_ENV_PORTS[key];
      if (lockedPort !== undefined) {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isInteger(parsed) || String(parsed) !== value || parsed !== lockedPort) {
          throw new BadRequestException(
            `generatedEnv port mismatch for ${key}: expected ${lockedPort}, got "${value}"`,
          );
        }
      }
    }

    return rawEnv;
  }

  private buildDefaultEnv(layers: Record<string, string | string[]>): string {
    const lines = [
      '# AllAboutIT v_0.0.1 Locked Ports (packages/shared/env-contract.json)',
      'CL_USER_PORT=5000',
      'SERVER_PORT=3000',
      'AI_PORT=3100',
      'POSTGRES_PORT=5432',
      'REDIS_PORT=6379',
    ];

    for (const [layer, reserved] of Object.entries(RESERVED_LAYER_ENV_VARS)) {
      if (Object.prototype.hasOwnProperty.call(layers, layer)) {
        lines.push(`${reserved.varName}=${reserved.port}`);
      }
    }

    return `${lines.join('\n')}\n`;
  }
}
