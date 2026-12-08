import { createHash } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SyncSource, SyncStatus, TemplateStatus } from '@prisma/client';
import type { Queue } from 'bullmq';
import type { EnvConfig } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CMS_SYNC_QUEUE, type CmsSyncJobData } from '../queue/queue.constants.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService, extractRedisErrorReason } from '../redis/redis.service.js';
import { CmsValidationException, CmsValidatorService } from './cms-validator.service.js';
import type {
  CmsSourceOverrides,
  DriveSyncStats,
  SyncSourceScope,
  ValidatedRegistryPayload,
} from './cms.types.js';
import { DriveKnowledgeSyncService } from './drive-knowledge-sync.service.js';
import { GoogleWorkspaceConnector } from './google-workspace.connector.js';

export interface SyncExecutionOptions extends CmsSourceOverrides {
  triggeredById?: string;
  dryRun?: boolean;
  source?: SyncSourceScope;
}

export interface SyncExecutionResult {
  versionHash: string;
  snapshotId: string | null;
  recordsProcessed: number;
  durationMs: number;
  dryRun: boolean;
  driveStats?: DriveSyncStats;
}

export interface AsyncSyncResult {
  queued: boolean;
  jobId: string;
  queue: string;
}

@Injectable()
export class CmsSyncService implements OnModuleInit {
  private readonly logger = new Logger(CmsSyncService.name);

  constructor(
    private readonly connector: GoogleWorkspaceConnector,
    private readonly validator: CmsValidatorService,
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService<EnvConfig, true>,
    @InjectQueue(CMS_SYNC_QUEUE) private readonly cmsSyncQueue: Queue<CmsSyncJobData>,
    @Optional() private readonly driveKnowledgeSyncService?: DriveKnowledgeSyncService,
  ) {}

  async onModuleInit(): Promise<void> {
    const cronEnabled = this.configService.get('CMS_SYNC_CRON_ENABLED', { infer: true });
    if (!cronEnabled) {
      return;
    }

    const cronPattern = this.configService.get('CMS_SYNC_CRON', { infer: true });
    try {
      await this.cmsSyncQueue.upsertJobScheduler(
        'cms-sync-repeatable',
        { pattern: cronPattern },
        {
          name: 'sync-sheets',
          data: {
            triggeredBy: 'cron',
            timestamp: new Date().toISOString(),
          },
        },
      );
      this.logger.log(`Registered CMS sync repeatable job with cron "${cronPattern}"`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Skipping CMS sync cron registration (Redis/BullMQ unavailable): ${reason}`);
    }
  }

  async enqueueAsyncSync(
    triggeredById?: string,
    overrides: CmsSourceOverrides = {},
    source: SyncSourceScope = 'all',
  ): Promise<AsyncSyncResult> {
    if (typeof this.redisService?.ping === 'function') {
      const redisHealth = await this.redisService.ping();
      if (!redisHealth.ok) {
        throw new ServiceUnavailableException(
          'Redis queue is unavailable. Async CMS sync requires an active Redis connection.',
        );
      }
    }

    const jobName = source === 'drive' ? 'sync-drive' : 'sync-sheets';
    try {
      const job = await this.cmsSyncQueue.add(jobName, {
        triggeredBy: triggeredById,
        timestamp: new Date().toISOString(),
        payload: {
          source,
          ...(overrides.frameworkSheetId ? { frameworkSheetId: overrides.frameworkSheetId } : {}),
          ...(overrides.knowledgeFolderId ? { knowledgeFolderId: overrides.knowledgeFolderId } : {}),
          ...(overrides.progLangFolderId ? { progLangFolderId: overrides.progLangFolderId } : {}),
        },
      });
      return {
        queued: true,
        jobId: String(job.id ?? 'unknown'),
        queue: CMS_SYNC_QUEUE,
      };
    } catch (error) {
      const reason = extractRedisErrorReason(error);
      this.logger.warn(`Failed to enqueue async CMS sync job (${reason}).`);
      throw new ServiceUnavailableException(
        'Redis queue is unavailable. Async CMS sync requires an active Redis connection.',
      );
    }
  }

  async syncAll(options: SyncExecutionOptions = {}): Promise<SyncExecutionResult> {
    const startedAt = performance.now();
    const dryRun = Boolean(options.dryRun);
    const source: SyncSourceScope = options.source ?? 'all';

    if (source === 'drive') {
      return this.syncDriveOnly(options, startedAt);
    }

    const extraction = await this.connector.fetchAll({
      frameworkSheetId: options.frameworkSheetId,
      knowledgeFolderId: options.knowledgeFolderId,
      progLangFolderId: options.progLangFolderId,
    });

    let payload: ValidatedRegistryPayload;
    try {
      payload = this.validator.validateAndNormalize(extraction);
    } catch (error) {
      if (error instanceof CmsValidationException) {
        const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
        if (!dryRun) {
          await this.recordFailedSyncLog(options.triggeredById, error, durationMs);
        }
      }
      throw error;
    }

    if (source === 'sheets') {
      payload = { ...payload, skillsTree: [] };
    }

    const versionHash = this.computeVersionHash(payload);
    const recordsProcessed =
      payload.techStacks.length + payload.combinations.length + payload.skillsTree.length;

    if (dryRun) {
      const driveStats =
        source === 'all' && this.driveKnowledgeSyncService
          ? await this.driveKnowledgeSyncService.syncDriveNodes(payload.skillsTree, {
              triggeredById: options.triggeredById,
              dryRun: true,
              recordSyncLog: false,
            })
          : undefined;
      return {
        versionHash,
        snapshotId: null,
        recordsProcessed,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        dryRun: true,
        ...(driveStats ? { driveStats } : {}),
      };
    }

    const { snapshotId, approvedTemplates } = await this.prisma.$transaction(async (tx) => {
      await tx.registrySnapshot.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      const rawPayloadJson = payload as unknown as Prisma.InputJsonValue;
      const snapshot = await tx.registrySnapshot.upsert({
        where: { versionHash },
        create: {
          versionHash,
          rawPayloadJson,
          isActive: true,
          syncedById: options.triggeredById ?? null,
        },
        update: {
          rawPayloadJson,
          isActive: true,
          syncedById: options.triggeredById ?? null,
        },
      });

      const activeSlugs: string[] = [];
      for (const stack of payload.techStacks) {
        activeSlugs.push(stack.slug);
        await tx.techStack.upsert({
          where: { slug: stack.slug },
          create: {
            slug: stack.slug,
            layer: stack.layer,
            name: stack.name,
            language: stack.language,
            repoUrl: stack.repoUrl,
            defaultPort: stack.defaultPort,
            byColor: stack.byColor,
            archType: stack.archType,
            scaleTags: stack.scaleTags,
            ratingScore: stack.ratingScore,
            status: TemplateStatus.APPROVED,
            isActive: true,
          },
          update: {
            layer: stack.layer,
            name: stack.name,
            language: stack.language,
            repoUrl: stack.repoUrl,
            defaultPort: stack.defaultPort,
            byColor: stack.byColor,
            archType: stack.archType,
            scaleTags: stack.scaleTags,
            ratingScore: stack.ratingScore,
            isActive: true,
          },
        });
      }

      if (activeSlugs.length > 0) {
        await tx.techStack.updateMany({
          where: {
            slug: { notIn: activeSlugs },
            isActive: true,
          },
          data: { isActive: false },
        });
      }

      if (source === 'all' && !this.driveKnowledgeSyncService) {
        for (const node of payload.skillsTree) {
          await tx.skillNode.upsert({
            where: { slug: node.slug },
            create: {
              slug: node.slug,
              pillar: node.pillar,
              category: node.category,
              title: node.title,
              byColor: node.byColor,
              sourcePath: node.sourcePath,
              contentMd: node.contentMd,
              sortOrder: node.sortOrder,
            },
            update: {
              pillar: node.pillar,
              category: node.category,
              title: node.title,
              byColor: node.byColor,
              sourcePath: node.sourcePath,
              contentMd: node.contentMd,
              sortOrder: node.sortOrder,
            },
          });
        }
      }

      const templates = await tx.techStack.findMany({
        where: { isActive: true, status: TemplateStatus.APPROVED },
        orderBy: [{ layer: 'asc' }, { ratingScore: 'desc' }],
      });

      const txDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
      await tx.syncLog.create({
        data: {
          source: SyncSource.GOOGLE_SHEETS,
          status: SyncStatus.SUCCESS,
          triggeredById: options.triggeredById ?? null,
          snapshotId: snapshot.id,
          recordsProcessed,
          durationMs: txDurationMs,
        },
      });

      return { snapshotId: snapshot.id, approvedTemplates: templates };
    });

    await this.warmRedisCaches(versionHash, snapshotId, payload, approvedTemplates);

    let driveStats: DriveSyncStats | undefined;
    if (source === 'all' && this.driveKnowledgeSyncService) {
      driveStats = await this.driveKnowledgeSyncService.syncDriveNodes(payload.skillsTree, {
        triggeredById: options.triggeredById,
        dryRun: false,
        recordSyncLog: true,
      });
    }

    return {
      versionHash,
      snapshotId,
      recordsProcessed,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      dryRun: false,
      ...(driveStats ? { driveStats } : {}),
    };
  }

  private async syncDriveOnly(
    options: SyncExecutionOptions,
    startedAt: number,
  ): Promise<SyncExecutionResult> {
    const dryRun = Boolean(options.dryRun);
    const driveExtraction = await this.connector.fetchDriveOnly({
      knowledgeFolderId: options.knowledgeFolderId,
      progLangFolderId: options.progLangFolderId,
    });

    let validatedNodes;
    try {
      validatedNodes = this.validator.validateDriveSkillNodes(driveExtraction.skillNodes);
    } catch (error) {
      if (error instanceof CmsValidationException) {
        const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
        if (!dryRun) {
          await this.recordFailedSyncLog(options.triggeredById, error, durationMs, SyncSource.GOOGLE_DRIVE);
        }
      }
      throw error;
    }

    const versionHash = createHash('sha256').update(JSON.stringify(validatedNodes)).digest('hex');
    const driveStats = this.driveKnowledgeSyncService
      ? await this.driveKnowledgeSyncService.syncDriveNodes(validatedNodes, {
          triggeredById: options.triggeredById,
          dryRun,
          recordSyncLog: !dryRun,
        })
      : undefined;

    return {
      versionHash,
      snapshotId: null,
      recordsProcessed: validatedNodes.length,
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      dryRun,
      ...(driveStats ? { driveStats } : {}),
    };
  }

  async getSyncLogs(query: {
    page?: number;
    limit?: number;
    source?: SyncSource;
    status?: SyncStatus;
  } = {}) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(Math.max(1, query.limit ?? 20), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.SyncLogWhereInput = {};
    if (query.source) {
      where.source = query.source;
    }
    if (query.status) {
      where.status = query.status;
    }

    const include = {
      triggeredBy: {
        select: { id: true, username: true, avatarUrl: true },
      },
      snapshot: {
        select: { id: true, versionHash: true, isActive: true },
      },
    } as const;

    const [items, total] = await Promise.all([
      this.prisma.syncLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include,
      }),
      this.prisma.syncLog.count({ where }),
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

  async getSyncLogById(id: string) {
    const log = await this.prisma.syncLog.findUnique({
      where: { id },
      include: {
        triggeredBy: {
          select: { id: true, username: true, avatarUrl: true },
        },
        snapshot: {
          select: { id: true, versionHash: true, isActive: true },
        },
      },
    });

    if (!log) {
      throw new NotFoundException(`Sync log "${id}" not found`);
    }

    return log;
  }

  private computeVersionHash(payload: ValidatedRegistryPayload): string {
    const canonical = {
      version: payload.version,
      techStacks: payload.techStacks,
      combinations: payload.combinations,
      note: payload.note,
      tutorial: payload.tutorial,
      calculator: payload.calculator,
      skillsTree: payload.skillsTree,
    };
    return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  }

  private async recordFailedSyncLog(
    triggeredById: string | undefined,
    error: CmsValidationException,
    durationMs: number,
    source: SyncSource = SyncSource.GOOGLE_SHEETS,
  ): Promise<void> {
    try {
      await this.prisma.syncLog.create({
        data: {
          source,
          status: SyncStatus.FAILED,
          triggeredById: triggeredById ?? null,
          recordsProcessed: 0,
          errorDetailsJson: error.errors as unknown as Prisma.InputJsonValue,
          durationMs,
        },
      });
    } catch (logError) {
      this.logger.error(
        `Failed to persist SyncLog error record: ${
          logError instanceof Error ? logError.message : String(logError)
        }`,
      );
    }
  }

  private async warmRedisCaches(
    versionHash: string,
    snapshotId: string,
    payload: ValidatedRegistryPayload,
    approvedTemplates: unknown[],
  ): Promise<void> {
    try {
      await Promise.all([
        this.redisService.setJson(REDIS_CACHE_KEYS.REGISTRY_ACTIVE, {
          versionHash,
          snapshotId,
          ...payload,
        }),
        this.redisService.setJson(REDIS_CACHE_KEYS.TEMPLATES_APPROVED, approvedTemplates),
        this.redisService.setJson(REDIS_CACHE_KEYS.SKILLS_TREE, payload.skillsTree),
        this.redisService.delByPrefix?.(REDIS_CACHE_KEYS.CALCULATOR_ESTIMATE_PREFIX),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Redis cache warm-up failed after DB commit (non-fatal): ${reason}`,
      );
    }
  }
}
