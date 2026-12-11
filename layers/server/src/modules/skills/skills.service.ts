import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../../redis/redis.constants.js';
import { RedisService } from '../../redis/redis.service.js';
import type {
  QuerySkillTreeDto,
  UpdateSkillNodeDetailDto,
  UpdateSkillProgressDto,
} from './dto/skills.dto.js';
import {
  getSkillNodesCacheKey,
  getUserProgressCacheKey,
  SKILLS_NODES_CACHE_TTL_SECONDS,
  SKILLS_PROGRESS_CACHE_TTL_SECONDS,
} from './skills.constants.js';
import type {
  CachedSkillNode,
  CachedUserProgressItem,
  SkillNodeDetail,
  SkillProgressSummary,
  SkillTrackSummary,
  SkillTreeNode,
  SkillTreeResponse,
  UpdateSkillProgressResponse,
} from './skills.types.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DRIVE_LOCKED_MESSAGE =
  'Danh mục bài học được quản lý tập trung trong Google Drive. Không thể tạo mới hoặc xóa trên Web.';

function unquoteYaml(val: string): string {
  return val.trim().replace(/^['"]|['"]$/g, '').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

function extractMarkdownSection(body: string, heading: string): string | null {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^##\\s+${escaped}\\s*\\r?\\n([\\s\\S]*?)(?=^##\\s+|$)`, 'm');
  const match = pattern.exec(body);
  const text = match?.[1]?.trim();
  return text && text.length > 0 ? text : null;
}

export function extractSkillNodeMetadata(
  contentMd?: string,
  sourcePath?: string | null,
): {
  level: string | null;
  topic: string | null;
  summary: string | null;
  practiceNote: string | null;
  referenceUrl: string | null;
  orderIndex: number | null;
} {
  let level: string | null = null;
  let topic: string | null = null;
  let referenceUrl: string | null = null;
  let orderIndex: number | null = null;
  let body = contentMd ?? '';

  const fmMatch = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/.exec(body);
  if (fmMatch?.[1]) {
    const block = fmMatch[1];
    body = body.slice(fmMatch[0].length);

    const levelMatch = /^level\s*:\s*(.+)$/im.exec(block);
    if (levelMatch?.[1]) level = unquoteYaml(levelMatch[1]);

    const topicMatch = /^topic\s*:\s*(.+)$/im.exec(block);
    if (topicMatch?.[1]) topic = unquoteYaml(topicMatch[1]);

    const urlMatch = /^reference_url\s*:\s*(.+)$/im.exec(block);
    if (urlMatch?.[1]) referenceUrl = unquoteYaml(urlMatch[1]);

    const orderMatch = /^order_index\s*:\s*(-?\d+)/im.exec(block);
    if (orderMatch?.[1]) {
      const parsed = Number.parseInt(orderMatch[1], 10);
      if (Number.isFinite(parsed)) orderIndex = parsed;
    }
  }

  if (!level && sourcePath) {
    const segments = sourcePath.split('/').filter(Boolean);
    if (segments.length >= 5) {
      level = segments[3] ?? null;
      if (!topic && segments.length >= 6) {
        topic = segments[4] ?? null;
      }
    }
  }

  const summary = extractMarkdownSection(body, 'Mục tiêu bài học');
  const practiceNote = extractMarkdownSection(body, 'Gợi ý thực hành');

  return {
    level,
    topic,
    summary,
    practiceNote,
    referenceUrl,
    orderIndex,
  };
}

function escapeYaml(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

export function buildSkillLessonMarkdown(params: {
  pillar: string;
  language: string;
  level: string;
  topic: string;
  orderIndex: number;
  summary: string | null;
  practiceNote: string | null;
  referenceUrl: string | null;
  extraContentMd?: string | null;
}): string {
  const frontmatterLines = [
    '---',
    `pillar: "${escapeYaml(params.pillar)}"`,
    `language: "${escapeYaml(params.language)}"`,
    `level: "${escapeYaml(params.level)}"`,
    `topic: "${escapeYaml(params.topic)}"`,
    `order_index: ${params.orderIndex}`,
  ];
  if (params.referenceUrl) {
    frontmatterLines.push(`reference_url: "${escapeYaml(params.referenceUrl)}"`);
  }
  frontmatterLines.push('---');

  const sections = [frontmatterLines.join('\n')];
  if (params.summary?.trim()) {
    sections.push(`## Mục tiêu bài học\n${params.summary.trim()}`);
  }
  if (params.practiceNote?.trim()) {
    sections.push(`## Gợi ý thực hành\n${params.practiceNote.trim()}`);
  }
  if (params.extraContentMd?.trim()) {
    const stripped = params.extraContentMd
      .replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n?/, '')
      .trim();
    if (stripped) {
      sections.push(stripped);
    }
  }
  if (params.referenceUrl?.trim()) {
    sections.push(`## Mã nguồn tham khảo\n[${params.referenceUrl.trim()}](${params.referenceUrl.trim()})`);
  }

  return sections.join('\n\n');
}

@Injectable()
export class SkillsService {
  private readonly logger = new Logger(SkillsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getSkillTree(
    userId?: string,
    query: QuerySkillTreeDto = {},
  ): Promise<SkillTreeResponse> {
    const track = query.track?.trim() || undefined;
    const [nodes, progressItems] = await Promise.all([
      this.getCachedOrFetchNodes(track),
      userId ? this.getCachedOrFetchUserProgress(userId) : Promise.resolve([]),
    ]);

    return this.buildSkillTreeResponse(nodes, progressItems);
  }

  async getSkillNodeDetail(idOrSlug: string): Promise<SkillNodeDetail> {
    const trimmed = idOrSlug.trim();
    const node = await this.prisma.skillNode.findFirst({
      where: UUID_REGEX.test(trimmed)
        ? { OR: [{ id: trimmed }, { slug: trimmed }] }
        : { slug: trimmed },
      select: {
        id: true,
        slug: true,
        pillar: true,
        category: true,
        title: true,
        byColor: true,
        sourcePath: true,
        contentMd: true,
        parentId: true,
        sortOrder: true,
        isAdminEdited: true,
      },
    });

    if (!node) {
      throw new NotFoundException(`SkillNode "${idOrSlug}" not found`);
    }

    const meta = extractSkillNodeMetadata(node.contentMd, node.sourcePath);
    return {
      ...node,
      ...meta,
    };
  }

  async updateProgress(
    userId: string,
    dto: UpdateSkillProgressDto,
  ): Promise<UpdateSkillProgressResponse> {
    const existingNode = await this.prisma.skillNode.findUnique({
      where: { id: dto.nodeId },
      select: { id: true },
    });

    if (!existingNode) {
      throw new NotFoundException(`SkillNode with id "${dto.nodeId}" not found`);
    }

    // Self-serve progress tracking: no prerequisite lock, checkpoint gate, or quiz check.
    const updated = await this.prisma.userSkillProgress.upsert({
      where: {
        userId_nodeId: {
          userId,
          nodeId: dto.nodeId,
        },
      },
      create: {
        userId,
        nodeId: dto.nodeId,
        completed: dto.completed,
      },
      update: {
        completed: dto.completed,
      },
      select: {
        nodeId: true,
        completed: true,
        updatedAt: true,
      },
    });

    await this.invalidateUserProgressCache(userId);

    const [totalNodes, completedNodes] = await Promise.all([
      this.prisma.skillNode.count(),
      this.prisma.userSkillProgress.count({
        where: { userId, completed: true },
      }),
    ]);

    return {
      nodeId: updated.nodeId,
      completed: updated.completed,
      updatedAt: updated.updatedAt.toISOString(),
      summary: this.computeSummary(totalNodes, completedNodes),
    };
  }

  createSkillNode(): Promise<SkillNodeDetail> {
    return Promise.reject(new ForbiddenException(DRIVE_LOCKED_MESSAGE));
  }

  async updateSkillNode(id: string, dto: UpdateSkillNodeDetailDto): Promise<SkillNodeDetail> {
    const existing = await this.prisma.skillNode.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`SkillNode "${id}" not found`);
    }

    const currentMeta = extractSkillNodeMetadata(existing.contentMd, existing.sourcePath);
    const pillar = existing.pillar;
    const language = existing.category;
    const level = currentMeta.level || 'Starter';
    const topic = currentMeta.topic || 'Chung';
    const orderIndex = currentMeta.orderIndex ?? 1;
    const referenceUrl = currentMeta.referenceUrl ?? null;

    const summary =
      dto.summary !== undefined
        ? dto.summary === null
          ? null
          : dto.summary.trim() || null
        : currentMeta.summary;
    const practiceNote =
      dto.practiceNote !== undefined
        ? dto.practiceNote === null
          ? null
          : dto.practiceNote.trim() || null
        : currentMeta.practiceNote;

    let extraContentMd: string | null;
    if (dto.contentMd !== undefined) {
      extraContentMd =
        dto.contentMd === null ? null : dto.contentMd.trim() || null;
    } else {
      // Preserve any existing body content beyond the structured sections
      const bodyWithoutFm = existing.contentMd
        .replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n?/, '')
        .replace(/^##\s+Mục tiêu bài học\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, '')
        .replace(/^##\s+Gợi ý thực hành\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, '')
        .replace(/^##\s+Mã nguồn tham khảo\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, '')
        .trim();
      extraContentMd = bodyWithoutFm || null;
    }

    const contentMd = buildSkillLessonMarkdown({
      pillar,
      language,
      level,
      topic,
      orderIndex,
      summary,
      practiceNote,
      referenceUrl,
      extraContentMd,
    });

    const updated = await this.prisma.skillNode.update({
      where: { id },
      data: {
        contentMd,
        isAdminEdited: true,
      },
    });

    await this.refreshSkillsTreeCache();
    return {
      ...updated,
      ...extractSkillNodeMetadata(updated.contentMd, updated.sourcePath),
    };
  }

  deleteSkillNode(): Promise<{ deleted: boolean; id: string }> {
    return Promise.reject(new ForbiddenException(DRIVE_LOCKED_MESSAGE));
  }

  async refreshSkillsTreeCache(): Promise<void> {
    try {
      const skillsTree = await this.prisma.skillNode.findMany({
        orderBy: [{ pillar: 'asc' }, { category: 'asc' }, { sortOrder: 'asc' }],
      });
      await this.redisService.setJson(REDIS_CACHE_KEYS.SKILLS_TREE, skillsTree);
      await this.redisService.delByPrefix?.('skills:tree:nodes:');
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to refresh Redis skills:tree cache (non-fatal): ${reason}`);
    }
  }

  private async getCachedOrFetchNodes(track?: string): Promise<CachedSkillNode[]> {
    const cacheKey = getSkillNodesCacheKey(track);

    try {
      const cached = await this.redisService.getJson<CachedSkillNode[]>(cacheKey);
      if (cached !== null) {
        return cached;
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to read Redis skill nodes cache (${cacheKey}): ${reason}`);
    }

    const nodes = await this.prisma.skillNode.findMany({
      where: track
        ? {
            OR: [
              { pillar: { equals: track, mode: 'insensitive' } },
              { category: { equals: track, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: [{ pillar: 'asc' }, { category: 'asc' }, { sortOrder: 'asc' }, { title: 'asc' }],
      select: {
        id: true,
        slug: true,
        pillar: true,
        category: true,
        title: true,
        byColor: true,
        sourcePath: true,
        contentMd: true,
        parentId: true,
        sortOrder: true,
        isAdminEdited: true,
      },
    });

    try {
      await this.redisService.setJson(cacheKey, nodes, SKILLS_NODES_CACHE_TTL_SECONDS);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to write Redis skill nodes cache (${cacheKey}): ${reason}`);
    }

    return nodes;
  }

  private async getCachedOrFetchUserProgress(userId: string): Promise<CachedUserProgressItem[]> {
    const cacheKey = getUserProgressCacheKey(userId);

    try {
      const cached = await this.redisService.getJson<CachedUserProgressItem[]>(cacheKey);
      if (cached !== null) {
        return cached;
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to read Redis user progress cache (${cacheKey}): ${reason}`);
    }

    const rows = await this.prisma.userSkillProgress.findMany({
      where: { userId },
      select: {
        nodeId: true,
        completed: true,
        updatedAt: true,
      },
    });

    const items: CachedUserProgressItem[] = rows.map((row) => ({
      nodeId: row.nodeId,
      completed: row.completed,
      updatedAt: row.updatedAt.toISOString(),
    }));

    try {
      await this.redisService.setJson(cacheKey, items, SKILLS_PROGRESS_CACHE_TTL_SECONDS);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to write Redis user progress cache (${cacheKey}): ${reason}`);
    }

    return items;
  }

  private async invalidateUserProgressCache(userId: string): Promise<void> {
    const cacheKey = getUserProgressCacheKey(userId);
    try {
      await this.redisService.del(cacheKey);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to invalidate Redis user progress cache (${cacheKey}): ${reason}`);
    }
  }

  private buildSkillTreeResponse(
    nodes: readonly CachedSkillNode[],
    progressItems: readonly CachedUserProgressItem[],
  ): SkillTreeResponse {
    const progressByNodeId = new Map<string, CachedUserProgressItem>();
    for (const item of progressItems) {
      progressByNodeId.set(item.nodeId, item);
    }

    const treeNodeById = new Map<string, SkillTreeNode>();
    const trackCounts = new Map<string, { total: number; completed: number }>();

    for (const node of nodes) {
      const progress = progressByNodeId.get(node.id);
      const completed = progress?.completed ?? false;
      const meta = extractSkillNodeMetadata(node.contentMd, node.sourcePath);

      treeNodeById.set(node.id, {
        id: node.id,
        slug: node.slug,
        pillar: node.pillar,
        category: node.category,
        title: node.title,
        byColor: node.byColor,
        sourcePath: node.sourcePath,
        parentId: node.parentId,
        sortOrder: node.sortOrder,
        isAdminEdited: node.isAdminEdited ?? false,
        completed,
        updatedAt: progress?.updatedAt ?? null,
        ...meta,
        children: [],
      });

      const currentTrackCount = trackCounts.get(node.pillar) ?? { total: 0, completed: 0 };
      currentTrackCount.total += 1;
      if (completed) {
        currentTrackCount.completed += 1;
      }
      trackCounts.set(node.pillar, currentTrackCount);
    }

    const rootsByTrack = new Map<string, SkillTreeNode[]>();

    for (const node of nodes) {
      const treeNode = treeNodeById.get(node.id);
      if (!treeNode) {
        continue;
      }

      const parent =
        node.parentId && node.parentId !== node.id
          ? treeNodeById.get(node.parentId)
          : undefined;

      if (parent && parent.pillar === treeNode.pillar) {
        parent.children.push(treeNode);
      } else {
        const trackRoots = rootsByTrack.get(treeNode.pillar);
        if (trackRoots) {
          trackRoots.push(treeNode);
        } else {
          rootsByTrack.set(treeNode.pillar, [treeNode]);
        }
      }
    }

    let totalNodes = 0;
    let totalCompleted = 0;
    const tracks: SkillTrackSummary[] = [];

    for (const [trackName, counts] of trackCounts.entries()) {
      totalNodes += counts.total;
      totalCompleted += counts.completed;
      const summary = this.computeSummary(counts.total, counts.completed);
      tracks.push({
        track: trackName,
        totalNodes: summary.totalNodes,
        completedNodes: summary.completedNodes,
        progressPercent: summary.progressPercent,
        nodes: rootsByTrack.get(trackName) ?? [],
      });
    }

    return {
      summary: this.computeSummary(totalNodes, totalCompleted),
      tracks,
    };
  }

  private computeSummary(totalNodes: number, completedNodes: number): SkillProgressSummary {
    const progressPercent =
      totalNodes > 0 ? Math.round((completedNodes / totalNodes) * 10_000) / 100 : 0;

    return {
      totalNodes,
      completedNodes,
      progressPercent,
    };
  }
}
