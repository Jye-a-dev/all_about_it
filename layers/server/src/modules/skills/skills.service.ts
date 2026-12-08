import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import type { QuerySkillTreeDto, UpdateSkillProgressDto } from './dto/skills.dto.js';
import {
  getSkillNodesCacheKey,
  getUserProgressCacheKey,
  SKILLS_NODES_CACHE_TTL_SECONDS,
  SKILLS_PROGRESS_CACHE_TTL_SECONDS,
} from './skills.constants.js';
import type {
  CachedSkillNode,
  CachedUserProgressItem,
  SkillProgressSummary,
  SkillTrackSummary,
  SkillTreeNode,
  SkillTreeResponse,
  UpdateSkillProgressResponse,
} from './skills.types.js';

@Injectable()
export class SkillsService {
  private readonly logger = new Logger(SkillsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getSkillTree(userId: string, query: QuerySkillTreeDto): Promise<SkillTreeResponse> {
    const track = query.track?.trim() || undefined;
    const [nodes, progressItems] = await Promise.all([
      this.getCachedOrFetchNodes(track),
      this.getCachedOrFetchUserProgress(userId),
    ]);

    return this.buildSkillTreeResponse(nodes, progressItems);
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
        parentId: true,
        sortOrder: true,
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
        completed,
        updatedAt: progress?.updatedAt ?? null,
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
