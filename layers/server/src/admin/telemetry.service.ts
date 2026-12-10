import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SyncSource, SyncStatus, TemplateStatus } from '@prisma/client';
import type { EnvConfig } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService } from '../redis/redis.service.js';

const STALE_THRESHOLD_DAYS = 180;
const STALE_THRESHOLD_MS = STALE_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;

export interface FailedTelemetryRepo {
  slug: string;
  repoUrl: string;
  status?: number;
  reason: string;
}

export interface TelemetrySyncResult {
  updatedCount: number;
  updated: number;
  staleCount: number;
  skippedCount: number;
  failedRepos: FailedTelemetryRepo[];
  durationMs: number;
  message: string;
}

interface GitHubRepoApiResponse {
  stargazers_count?: number;
  pushed_at?: string | null;
  archived?: boolean;
  open_issues_count?: number;
}

export function parseGitHubRepoUrl(
  rawUrl: string | null | undefined,
): { owner: string; repo: string } | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname.toLowerCase() !== 'github.com') {
      return null;
    }
    const segments = parsed.pathname
      .replace(/^\/+|\/+$/g, '')
      .replace(/\.git$/i, '')
      .split('/')
      .filter(Boolean);
    if (segments.length < 2) {
      return null;
    }
    const [owner, repo] = segments;
    if (!owner || !repo) {
      return null;
    }
    return { owner, repo };
  } catch {
    return null;
  }
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async syncGithubTelemetry(triggeredById?: string): Promise<TelemetrySyncResult> {
    const startedAt = performance.now();

    const activeStacks = await this.prisma.techStack.findMany({
      where: { isActive: true },
      orderBy: [{ layer: 'asc' }, { name: 'asc' }],
    });

    const token =
      (this.configService.get('GITHUB_TELEMETRY_TOKEN', { infer: true }) ?? '').trim() ||
      (this.configService.get('GITHUB_TOKEN', { infer: true }) ?? '').trim();

    let updatedCount = 0;
    let staleCount = 0;
    let skippedCount = 0;
    const failedRepos: FailedTelemetryRepo[] = [];

    for (const stack of activeStacks) {
      const parsed = parseGitHubRepoUrl(stack.repoUrl);
      if (!parsed || !stack.repoUrl) {
        skippedCount += 1;
        continue;
      }

      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'AllAboutIT-Telemetry-Sync/0.0.1',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      try {
        const response = await fetch(apiUrl, { method: 'GET', headers });
        if (!response.ok) {
          const reason =
            response.status === 403 || response.status === 429
              ? 'GitHub API rate limit exceeded'
              : `GitHub API returned HTTP ${response.status}`;
          this.logger.warn(`Telemetry skipped for "${stack.slug}" (${stack.repoUrl}): ${reason}`);
          failedRepos.push({
            slug: stack.slug,
            repoUrl: stack.repoUrl,
            status: response.status,
            reason,
          });
          continue;
        }

        const data = (await response.json()) as GitHubRepoApiResponse;
        const stars =
          typeof data.stargazers_count === 'number' && Number.isFinite(data.stargazers_count)
            ? data.stargazers_count
            : stack.stars;
        const lastCommitAt = data.pushed_at ? new Date(data.pushed_at) : stack.lastCommitAt;
        const validLastCommit =
          lastCommitAt && !Number.isNaN(lastCommitAt.getTime()) ? lastCommitAt : null;
        const isStale =
          Boolean(data.archived) ||
          (validLastCommit !== null && Date.now() - validLastCommit.getTime() > STALE_THRESHOLD_MS);

        await this.prisma.techStack.update({
          where: { id: stack.id },
          data: {
            stars,
            lastCommitAt: validLastCommit,
            isStale,
          },
        });

        updatedCount += 1;
        if (isStale) {
          staleCount += 1;
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Telemetry fetch failed for "${stack.slug}" (${stack.repoUrl}): ${reason}`);
        failedRepos.push({
          slug: stack.slug,
          repoUrl: stack.repoUrl,
          reason,
        });
      }
    }

    await this.refreshCaches();

    const durationMs = Math.max(1, Math.round(performance.now() - startedAt));

    try {
      await this.prisma.syncLog.create({
        data: {
          source: SyncSource.GITHUB_TELEMETRY,
          status: SyncStatus.SUCCESS,
          triggeredById: triggeredById ?? null,
          recordsProcessed: updatedCount,
          errorDetailsJson:
            failedRepos.length > 0
              ? ({ failedRepos } as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          durationMs,
        },
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to persist GITHUB_TELEMETRY SyncLog (non-fatal): ${reason}`);
    }

    return {
      updatedCount,
      updated: updatedCount,
      staleCount,
      skippedCount,
      failedRepos,
      durationMs,
      message: `Đã đồng bộ telemetry cho ${updatedCount} TechStack (${staleCount} stale, ${skippedCount} bỏ qua, ${failedRepos.length} lỗi).`,
    };
  }

  private async refreshCaches(): Promise<void> {
    try {
      const approvedTemplates = await this.prisma.techStack.findMany({
        where: { isActive: true, status: TemplateStatus.APPROVED },
        orderBy: [{ layer: 'asc' }, { ratingScore: 'desc' }],
      });

      await this.redisService.setJson(REDIS_CACHE_KEYS.TEMPLATES_APPROVED, approvedTemplates);

      const cachedRegistry = await this.redisService.getJson<Record<string, unknown>>(
        REDIS_CACHE_KEYS.REGISTRY_ACTIVE,
      );
      if (cachedRegistry && typeof cachedRegistry === 'object') {
        await this.redisService.setJson(REDIS_CACHE_KEYS.REGISTRY_ACTIVE, {
          ...cachedRegistry,
          telemetrySyncedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Redis telemetry cache refresh failed (non-fatal): ${reason}`);
    }
  }
}
