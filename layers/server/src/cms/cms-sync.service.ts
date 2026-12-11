import { createHash } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, SyncSource, SyncStatus, TemplateStatus } from '@prisma/client';
import type { Queue } from 'bullmq';
import type { EnvConfig } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CMS_SYNC_QUEUE, type CmsSyncJobData } from '../queue/queue.constants.js';
import { REDIS_CACHE_KEYS } from '../redis/redis.constants.js';
import { RedisService, extractRedisErrorReason } from '../redis/redis.service.js';
import { CmsValidationException, CmsValidatorService } from './cms-validator.service.js';
import {
  CALCULATOR_TAB,
  COMBINATION_TAB,
  NOTE_TAB,
  TECH_STACK_TABS,
  TUTORIAL_TAB,
} from './cms.constants.js';
import type {
  CmsSourceOverrides,
  CmsSyncScopeFilter,
  DrivePillar,
  DriveSyncStats,
  SyncDiffAddedItem,
  SyncDiffChangedItem,
  SyncDiffFieldChange,
  SyncDiffRemovedItem,
  SyncDiffResult,
  SyncSourceScope,
  SyncSourcesResponse,
  ValidatedCombination,
  ValidatedRegistryPayload,
  ValidatedSkillNode,
  ValidatedTechStack,
} from './cms.types.js';
import { DriveKnowledgeSyncService } from './drive-knowledge-sync.service.js';
import { GoogleWorkspaceConnector } from './google-workspace.connector.js';

export interface SyncExecutionOptions extends CmsSourceOverrides, CmsSyncScopeFilter {
  triggeredById?: string;
  dryRun?: boolean;
  source?: SyncSourceScope;
  existingSyncLogId?: string;
}

interface PartialSyncDiffScope {
  selectedTechStackLayers?: ReadonlySet<string>;
  includeCombinations?: boolean;
  drivePartialScope?: {
    inScopePillars: ReadonlySet<DrivePillar>;
    inScopeSourcePaths: ReadonlySet<string>;
  };
}

const TECH_STACK_TAB_SET = new Set<string>(TECH_STACK_TABS);

export interface SyncExecutionResult {
  versionHash: string;
  snapshotId: string | null;
  recordsProcessed: number;
  durationMs: number;
  dryRun: boolean;
  driveStats?: DriveSyncStats;
  diff?: SyncDiffResult;
}

export interface AsyncSyncResult {
  queued: boolean;
  jobId: string;
  queue: string;
}

export interface BackgroundSyncAcceptedResult {
  syncLogId: string;
  status: SyncStatus;
  dryRun: false;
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
    void this.cleanupExpiredSyncLogs().catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Startup SyncLog retention cleanup skipped: ${reason}`);
    });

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

  async getAvailableSyncSources(
    overrides: CmsSourceOverrides = {},
  ): Promise<SyncSourcesResponse> {
    return this.connector.listAvailableSources(overrides);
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

  async startBackgroundLiveSync(
    options: Omit<SyncExecutionOptions, 'dryRun' | 'existingSyncLogId'> = {},
  ): Promise<BackgroundSyncAcceptedResult> {
    const sourceScope: SyncSourceScope = options.source ?? 'all';
    const sheetsSelected =
      sourceScope !== 'drive' &&
      (options.sheetTabs === undefined || options.sheetTabs.length > 0);
    const syncSource =
      sourceScope === 'drive' || !sheetsSelected
        ? SyncSource.GOOGLE_DRIVE
        : SyncSource.GOOGLE_SHEETS;

    const syncLog = await this.prisma.syncLog.create({
      data: {
        source: syncSource,
        status: SyncStatus.RUNNING,
        triggeredById: options.triggeredById ?? null,
        recordsProcessed: 0,
      },
    });

    void this.executeLiveSyncInBackground(syncLog.id, options);

    return {
      syncLogId: syncLog.id,
      status: SyncStatus.RUNNING,
      dryRun: false,
    };
  }

  async executeLiveSyncInBackground(
    syncLogId: string,
    options: Omit<SyncExecutionOptions, 'dryRun' | 'existingSyncLogId'> = {},
  ): Promise<void> {
    const startedAt = performance.now();
    try {
      await this.syncAll({
        ...options,
        dryRun: false,
        existingSyncLogId: syncLogId,
      });
    } catch (error) {
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Background CMS sync (${syncLogId}) failed: ${message}`);

      try {
        const current = await this.prisma.syncLog.findUnique({
          where: { id: syncLogId },
          select: { status: true },
        });
        if (current && current.status === SyncStatus.RUNNING) {
          const errorDetailsJson: Prisma.InputJsonValue =
            error instanceof CmsValidationException
              ? (error.errors as unknown as Prisma.InputJsonValue)
              : ({ message });
          await this.prisma.syncLog.update({
            where: { id: syncLogId },
            data: {
              status: SyncStatus.FAILED,
              errorDetailsJson,
              durationMs,
            },
          });
        }
      } catch (updateError) {
        this.logger.error(
          `Failed to mark background SyncLog (${syncLogId}) as FAILED: ${
            updateError instanceof Error ? updateError.message : String(updateError)
          }`,
        );
      }
    }
  }

  async syncAll(options: SyncExecutionOptions = {}): Promise<SyncExecutionResult> {
    const startedAt = performance.now();
    const dryRun = Boolean(options.dryRun);
    const source: SyncSourceScope = options.source ?? 'all';

    const hasSheetTabFilter = options.sheetTabs !== undefined;
    const hasDriveFilter =
      options.driveFolderKeys !== undefined || options.driveFileIds !== undefined;
    const sheetsSelected =
      source !== 'drive' && (!hasSheetTabFilter || (options.sheetTabs?.length ?? 0) > 0);
    const driveSelected =
      source !== 'sheets' &&
      (!hasDriveFilter ||
        (options.driveFolderKeys?.length ?? 0) > 0 ||
        (options.driveFileIds?.length ?? 0) > 0);

    if (!sheetsSelected && !driveSelected) {
      throw new BadRequestException(
        'Vui lòng chọn ít nhất một Sheet tab hoặc thư mục/file Google Drive để đồng bộ.',
      );
    }

    if (!sheetsSelected && driveSelected) {
      return this.syncDriveOnly(options, startedAt);
    }

    const effectiveSource: SyncSourceScope = driveSelected ? 'all' : 'sheets';
    const scopeFilter: CmsSyncScopeFilter = {
      ...(options.sheetTabs !== undefined ? { sheetTabs: options.sheetTabs } : {}),
      ...(options.driveFolderKeys !== undefined
        ? { driveFolderKeys: options.driveFolderKeys }
        : {}),
      ...(options.driveFileIds !== undefined ? { driveFileIds: options.driveFileIds } : {}),
    };

    try {
      const extraction = await this.connector.fetchAll(
        {
          frameworkSheetId: options.frameworkSheetId,
          knowledgeFolderId: options.knowledgeFolderId,
          progLangFolderId: options.progLangFolderId,
        },
        scopeFilter,
      );

      let payload: ValidatedRegistryPayload;
      try {
        payload = this.validator.validateAndNormalize(extraction);
      } catch (error) {
        if (error instanceof CmsValidationException) {
          const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
          if (!dryRun) {
            await this.recordFailedSyncLog(
              options.triggeredById,
              error,
              durationMs,
              SyncSource.GOOGLE_SHEETS,
              options.existingSyncLogId,
            );
          }
        }
        throw error;
      }

      if (!driveSelected) {
        payload = { ...payload, skillsTree: [] };
      }

      const selectedTabSet = hasSheetTabFilter ? new Set(options.sheetTabs) : null;
      const selectedTechStackLayers = selectedTabSet
        ? new Set(
            Array.from(selectedTabSet)
              .filter((tab) => TECH_STACK_TAB_SET.has(tab))
              .map((tab) => tab.toLowerCase()),
          )
        : undefined;
      const drivePartialScope = this.buildDrivePartialScope(options, payload.skillsTree);

      const versionHash = this.computeVersionHash(payload);
      const recordsProcessed =
        payload.techStacks.length + payload.combinations.length + payload.skillsTree.length;
      const diff = await this.computeSyncDiff(payload, effectiveSource, {
        selectedTechStackLayers,
        includeCombinations: selectedTabSet ? selectedTabSet.has(COMBINATION_TAB) : true,
        drivePartialScope,
      });

      if (dryRun) {
        const driveStats =
          effectiveSource === 'all' && this.driveKnowledgeSyncService
            ? await this.driveKnowledgeSyncService.syncDriveNodes(payload.skillsTree, {
                triggeredById: options.triggeredById,
                dryRun: true,
                recordSyncLog: false,
                partialScope: drivePartialScope,
              })
            : undefined;
        return {
          versionHash,
          snapshotId: null,
          recordsProcessed,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          dryRun: true,
          diff,
          ...(driveStats ? { driveStats } : {}),
        };
      }

      const { snapshotId, approvedTemplates, snapshotPayload } = await this.prisma.$transaction(
        async (tx) => {
          const previousActiveSnapshot =
            selectedTabSet && typeof tx.registrySnapshot?.findFirst === 'function'
              ? await tx.registrySnapshot.findFirst({
                  where: { isActive: true },
                  orderBy: { createdAt: 'desc' },
                  select: { rawPayloadJson: true },
                })
              : null;

          const mergedPayload = this.mergePartialSnapshotPayload(
            payload,
            selectedTabSet,
            previousActiveSnapshot?.rawPayloadJson as Partial<ValidatedRegistryPayload> | null | undefined,
          );

          await tx.registrySnapshot.updateMany({
            where: { isActive: true },
            data: { isActive: false },
          });

          const rawPayloadJson = mergedPayload as unknown as Prisma.InputJsonValue;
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

          const activeSlugs = payload.techStacks.map((stack) => stack.slug);
          const existingStacksForMerge =
            activeSlugs.length > 0 && typeof tx.techStack?.findMany === 'function'
              ? await tx.techStack.findMany({
                  where: { slug: { in: activeSlugs } },
                  select: {
                    slug: true,
                    isAdminEdited: true,
                    architectureOverview: true,
                    whenToUse: true,
                    whenToAvoid: true,
                    detailNotes: true,
                  },
                })
              : [];
          const existingStackBySlug = new Map(
            existingStacksForMerge.map((s) => [s.slug, s]),
          );

          const STACK_CHUNK_SIZE = 20;
          for (let i = 0; i < payload.techStacks.length; i += STACK_CHUNK_SIZE) {
            const chunk = payload.techStacks.slice(i, i + STACK_CHUNK_SIZE);
            await Promise.all(
              chunk.map((stack) => {
                const existingMeta = existingStackBySlug.get(stack.slug);
                const preserveAdminGuidance = Boolean(existingMeta?.isAdminEdited);
                return tx.techStack.upsert({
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
                    architectureOverview: stack.architectureOverview ?? null,
                    whenToUse: stack.whenToUse ?? null,
                    whenToAvoid: stack.whenToAvoid ?? null,
                    sourceType: 'SHEETS_SYNC',
                    isAdminEdited: false,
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
                    architectureOverview: preserveAdminGuidance
                      ? existingMeta?.architectureOverview ?? stack.architectureOverview ?? null
                      : stack.architectureOverview ?? null,
                    whenToUse: preserveAdminGuidance
                      ? existingMeta?.whenToUse ?? stack.whenToUse ?? null
                      : stack.whenToUse ?? null,
                    whenToAvoid: preserveAdminGuidance
                      ? existingMeta?.whenToAvoid ?? stack.whenToAvoid ?? null
                      : stack.whenToAvoid ?? null,
                    detailNotes: preserveAdminGuidance ? existingMeta?.detailNotes ?? null : null,
                    ...(preserveAdminGuidance ? { isAdminEdited: true } : {}),
                    isActive: true,
                  },
                });
              }),
            );
          }

          if (selectedTechStackLayers) {
            if (selectedTechStackLayers.size > 0) {
              await tx.techStack.updateMany({
                where: {
                  layer: { in: Array.from(selectedTechStackLayers) },
                  slug: { notIn: activeSlugs },
                  sourceType: { not: 'MANUAL' },
                  isActive: true,
                },
                data: { isActive: false },
              });
            }
          } else if (activeSlugs.length > 0) {
            await tx.techStack.updateMany({
              where: {
                slug: { notIn: activeSlugs },
                sourceType: { not: 'MANUAL' },
                isActive: true,
              },
              data: { isActive: false },
            });
          }

          if (effectiveSource === 'all' && !this.driveKnowledgeSyncService) {
            if (typeof tx.skillNode?.deleteMany === 'function') {
              await tx.skillNode.deleteMany({
                where: {
                  OR: [
                    { slug: { startsWith: 'temp-skill-' } },
                    { title: { in: ['Temp Root Skill', 'Temp Child Skill'] } },
                  ],
                },
              });
            }
            for (let i = 0; i < payload.skillsTree.length; i += STACK_CHUNK_SIZE) {
              const chunk = payload.skillsTree.slice(i, i + STACK_CHUNK_SIZE);
              await Promise.all(
                chunk.map((node) =>
                  tx.skillNode.upsert({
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
                  }),
                ),
              );
            }
          }

          const templates = await tx.techStack.findMany({
            where: { isActive: true, status: TemplateStatus.APPROVED },
            orderBy: [{ layer: 'asc' }, { ratingScore: 'desc' }],
          });

          const txDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
          if (options.existingSyncLogId) {
            await tx.syncLog.update({
              where: { id: options.existingSyncLogId },
              data: {
                status: SyncStatus.SUCCESS,
                snapshotId: snapshot.id,
                recordsProcessed,
                durationMs: txDurationMs,
              },
            });
          } else {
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
          }

          return { snapshotId: snapshot.id, approvedTemplates: templates, snapshotPayload: mergedPayload };
        },
        { maxWait: 20000, timeout: 120000 },
      );

      await this.warmRedisCaches(versionHash, snapshotId, snapshotPayload, approvedTemplates);

      let driveStats: DriveSyncStats | undefined;
      if (effectiveSource === 'all' && this.driveKnowledgeSyncService) {
        driveStats = await this.driveKnowledgeSyncService.syncDriveNodes(payload.skillsTree, {
          triggeredById: options.triggeredById,
          dryRun: false,
          recordSyncLog: true,
          partialScope: drivePartialScope,
        });
      }

      return {
        versionHash,
        snapshotId,
        recordsProcessed,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        dryRun: false,
        diff,
        ...(driveStats ? { driveStats } : {}),
      };
    } catch (error) {
      if (error instanceof CmsValidationException) {
        throw error;
      }
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      if (!dryRun) {
        await this.recordUnexpectedFailedSyncLog(
          options.triggeredById,
          error,
          durationMs,
          SyncSource.GOOGLE_SHEETS,
          options.existingSyncLogId,
        );
      }
      if (error instanceof HttpException) {
        throw error;
      }
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`CMS sync failed unexpectedly: ${reason}`);
      throw new BadGatewayException(`Đồng bộ CMS thất bại: ${reason}`);
    }
  }

  private async syncDriveOnly(
    options: SyncExecutionOptions,
    startedAt: number,
  ): Promise<SyncExecutionResult> {
    const dryRun = Boolean(options.dryRun);
    const scopeFilter: CmsSyncScopeFilter = {
      ...(options.driveFolderKeys !== undefined
        ? { driveFolderKeys: options.driveFolderKeys }
        : {}),
      ...(options.driveFileIds !== undefined ? { driveFileIds: options.driveFileIds } : {}),
    };
    try {
      const driveExtraction = await this.connector.fetchDriveOnly(
        {
          knowledgeFolderId: options.knowledgeFolderId,
          progLangFolderId: options.progLangFolderId,
        },
        scopeFilter,
      );

      let validatedNodes: ValidatedSkillNode[];
      try {
        validatedNodes = this.validator.validateDriveSkillNodes(driveExtraction.skillNodes);
      } catch (error) {
        if (error instanceof CmsValidationException) {
          const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
          if (!dryRun) {
            await this.recordFailedSyncLog(
              options.triggeredById,
              error,
              durationMs,
              SyncSource.GOOGLE_DRIVE,
              options.existingSyncLogId,
            );
          }
        }
        throw error;
      }

      const drivePartialScope = this.buildDrivePartialScope(options, validatedNodes);
      const versionHash = createHash('sha256').update(JSON.stringify(validatedNodes)).digest('hex');
      const diff = await this.computeSyncDiff(
        {
          version: 'drive-only',
          generatedAt: new Date().toISOString(),
          techStacks: [],
          combinations: [],
          note: { colors: [], terms: [] },
          tutorial: [],
          calculator: [],
          skillsTree: validatedNodes,
        },
        'drive',
        { drivePartialScope },
      );
      const driveStats = this.driveKnowledgeSyncService
        ? await this.driveKnowledgeSyncService.syncDriveNodes(validatedNodes, {
            triggeredById: options.triggeredById,
            dryRun,
            recordSyncLog: !dryRun && !options.existingSyncLogId,
            partialScope: drivePartialScope,
          })
        : undefined;

      if (!dryRun && options.existingSyncLogId) {
        const finalDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
        await this.prisma.syncLog.update({
          where: { id: options.existingSyncLogId },
          data: {
            status: SyncStatus.SUCCESS,
            recordsProcessed: validatedNodes.length,
            durationMs: finalDurationMs,
          },
        });
      }

      return {
        versionHash,
        snapshotId: null,
        recordsProcessed: validatedNodes.length,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        dryRun,
        diff,
        ...(driveStats ? { driveStats } : {}),
      };
    } catch (error) {
      if (error instanceof CmsValidationException) {
        throw error;
      }
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      if (!dryRun) {
        await this.recordUnexpectedFailedSyncLog(
          options.triggeredById,
          error,
          durationMs,
          SyncSource.GOOGLE_DRIVE,
          options.existingSyncLogId,
        );
      }
      if (error instanceof HttpException) {
        throw error;
      }
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Drive sync failed unexpectedly: ${reason}`);
      throw new BadGatewayException(`Đồng bộ Google Drive thất bại: ${reason}`);
    }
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

    return {
      ...log,
      versionHash: log.snapshot?.versionHash ?? null,
      finishedAt:
        log.status === SyncStatus.RUNNING
          ? null
          : new Date(log.createdAt.getTime() + (log.durationMs ?? 0)).toISOString(),
    };
  }

  async deleteSyncLogs(ids: string[]): Promise<{ deletedCount: number }> {
    const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { deletedCount: 0 };
    }
    const result = await this.prisma.syncLog.deleteMany({
      where: { id: { in: uniqueIds } },
    });
    this.logger.log(`[SyncLogBulkDelete] Deleted ${result.count} selected sync log(s)`);
    return { deletedCount: result.count };
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupExpiredSyncLogs(): Promise<{ deletedCount: number }> {
    if (typeof this.prisma.syncLog?.deleteMany !== 'function') {
      return { deletedCount: 0 };
    }
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const result = await this.prisma.syncLog.deleteMany({
      where: {
        createdAt: {
          lt: cutoff,
        },
      },
    });
    this.logger.log(
      JSON.stringify({
        event: 'sync_log_retention_cleanup',
        deletedCount: result.count,
        retentionDays: 30,
        cutoffIso: cutoff.toISOString(),
      }),
    );
    return { deletedCount: result.count };
  }

  private buildDrivePartialScope(
    options: SyncExecutionOptions,
    skillsTree: readonly ValidatedSkillNode[],
  ): PartialSyncDiffScope['drivePartialScope'] | undefined {
    if (options.driveFolderKeys === undefined && options.driveFileIds === undefined) {
      return undefined;
    }
    const inScopePillars = new Set<DrivePillar>();
    for (const key of options.driveFolderKeys ?? []) {
      inScopePillars.add(key === 'knowledge' ? 'Knowledge' : 'Programming_Language');
    }
    const inScopeSourcePaths = new Set<string>(skillsTree.map((n) => n.sourcePath));
    return { inScopePillars, inScopeSourcePaths };
  }

  private mergePartialSnapshotPayload(
    payload: ValidatedRegistryPayload,
    selectedTabSet: ReadonlySet<string> | null,
    previous?: Partial<ValidatedRegistryPayload> | null,
  ): ValidatedRegistryPayload {
    if (!selectedTabSet || !previous) {
      return payload;
    }
    const selectedLayers = new Set(
      Array.from(selectedTabSet)
        .filter((tab) => TECH_STACK_TAB_SET.has(tab))
        .map((tab) => tab.toLowerCase()),
    );
    const preservedStacks = Array.isArray(previous.techStacks)
      ? previous.techStacks.filter((s) => !selectedLayers.has(s.layer.toLowerCase()))
      : [];
    return {
      ...payload,
      techStacks: [...preservedStacks, ...payload.techStacks],
      combinations: selectedTabSet.has(COMBINATION_TAB)
        ? payload.combinations
        : Array.isArray(previous.combinations)
          ? previous.combinations
          : payload.combinations,
      note: selectedTabSet.has(NOTE_TAB)
        ? payload.note
        : previous.note ?? payload.note,
      tutorial: selectedTabSet.has(TUTORIAL_TAB)
        ? payload.tutorial
        : Array.isArray(previous.tutorial)
          ? previous.tutorial
          : payload.tutorial,
      calculator: selectedTabSet.has(CALCULATOR_TAB)
        ? payload.calculator
        : Array.isArray(previous.calculator)
          ? previous.calculator
          : payload.calculator,
    };
  }

  private async computeSyncDiff(
    payload: ValidatedRegistryPayload,
    source: SyncSourceScope,
    partialScope: PartialSyncDiffScope = {},
  ): Promise<SyncDiffResult> {
    const added: SyncDiffAddedItem[] = [];
    const changed: SyncDiffChangedItem[] = [];
    const removed: SyncDiffRemovedItem[] = [];
    let unchangedCount = 0;

    const [existingStacks, existingSkillNodes, activeSnapshot] = await Promise.all([
      source !== 'drive' && typeof this.prisma.techStack?.findMany === 'function'
        ? this.prisma.techStack.findMany({ where: { isActive: true } })
        : Promise.resolve([]),
      source !== 'sheets' && typeof this.prisma.skillNode?.findMany === 'function'
        ? this.prisma.skillNode.findMany()
        : Promise.resolve([]),
      source !== 'drive' && typeof this.prisma.registrySnapshot?.findFirst === 'function'
        ? this.prisma.registrySnapshot.findFirst({
            where: { isActive: true },
            orderBy: { createdAt: 'desc' },
            select: { rawPayloadJson: true },
          })
        : Promise.resolve(null),
    ]);

    if (source !== 'drive') {
      const scopedExistingStacks = partialScope.selectedTechStackLayers
        ? existingStacks.filter((s) =>
            partialScope.selectedTechStackLayers!.has(s.layer.toLowerCase()),
          )
        : existingStacks;

      const existingStackMap = new Map(scopedExistingStacks.map((s) => [s.slug, s]));
      const incomingStackSlugs = new Set<string>();

      for (const stack of payload.techStacks) {
        incomingStackSlugs.add(stack.slug);
        const existing = existingStackMap.get(stack.slug);
        if (!existing) {
          added.push({
            entityType: 'TechStack',
            slug: stack.slug,
            name: stack.name,
            layer: stack.layer,
          });
          continue;
        }

        const changes = this.diffTechStackFields(existing, stack);
        if (changes.length > 0) {
          changed.push({
            entityType: 'TechStack',
            slug: stack.slug,
            name: stack.name,
            layer: stack.layer,
            changes,
          });
        } else {
          unchangedCount += 1;
        }
      }

      for (const existing of scopedExistingStacks) {
        if (existing.sourceType !== 'MANUAL' && !incomingStackSlugs.has(existing.slug)) {
          removed.push({
            entityType: 'TechStack',
            slug: existing.slug,
            name: existing.name,
            layer: existing.layer,
          });
        }
      }

      if (partialScope.includeCombinations !== false) {
        const rawJson = activeSnapshot?.rawPayloadJson as
          | { combinations?: ValidatedCombination[] }
          | null
          | undefined;
        const existingCombinations = Array.isArray(rawJson?.combinations)
          ? rawJson.combinations
          : [];
        const existingComboMap = new Map(existingCombinations.map((c) => [c.slug, c]));
        const incomingComboSlugs = new Set<string>();

        for (const combo of payload.combinations) {
          incomingComboSlugs.add(combo.slug);
          const existing = existingComboMap.get(combo.slug);
          if (!existing) {
            added.push({
              entityType: 'Combination',
              slug: combo.slug,
              name: combo.name,
              layer: combo.field,
            });
            continue;
          }

          const changes = this.diffCombinationFields(existing, combo);
          if (changes.length > 0) {
            changed.push({
              entityType: 'Combination',
              slug: combo.slug,
              name: combo.name,
              layer: combo.field,
              changes,
            });
          } else {
            unchangedCount += 1;
          }
        }

        for (const existing of existingCombinations) {
          if (!incomingComboSlugs.has(existing.slug)) {
            removed.push({
              entityType: 'Combination',
              slug: existing.slug,
              name: existing.name,
              layer: existing.field,
            });
          }
        }
      }
    }

    if (source !== 'sheets') {
      const driveScope = partialScope.drivePartialScope;
      const scopedExistingNodes = driveScope
        ? existingSkillNodes.filter(
            (n) =>
              driveScope.inScopePillars.has(n.pillar as DrivePillar) ||
              (typeof n.sourcePath === 'string' && driveScope.inScopeSourcePaths.has(n.sourcePath)),
          )
        : existingSkillNodes;

      const existingNodeMap = new Map(scopedExistingNodes.map((n) => [n.slug, n]));
      const incomingNodeSlugs = new Set<string>();

      for (const node of payload.skillsTree) {
        incomingNodeSlugs.add(node.slug);
        const existing = existingNodeMap.get(node.slug);
        if (!existing) {
          added.push({
            entityType: 'SkillNode',
            slug: node.slug,
            name: node.title,
            layer: node.pillar,
          });
          continue;
        }

        const changes = this.diffSkillNodeFields(existing, node);
        if (changes.length > 0) {
          changed.push({
            entityType: 'SkillNode',
            slug: node.slug,
            name: node.title,
            layer: node.pillar,
            changes,
          });
        } else {
          unchangedCount += 1;
        }
      }

      for (const existing of scopedExistingNodes) {
        if (existing.sourceType !== 'MANUAL' && !incomingNodeSlugs.has(existing.slug)) {
          removed.push({
            entityType: 'SkillNode',
            slug: existing.slug,
            name: existing.title,
            layer: existing.pillar,
          });
        }
      }
    }

    return {
      summary: {
        addedCount: added.length,
        changedCount: changed.length,
        removedCount: removed.length,
        unchangedCount,
      },
      added,
      changed,
      removed,
    };
  }

  private diffTechStackFields(
    existing: {
      layer: string;
      name: string;
      language: string | null;
      repoUrl: string | null;
      defaultPort: number | null;
      byColor: string | null;
      archType: string | null;
      scaleTags: string[];
      ratingScore: number;
    },
    incoming: ValidatedTechStack,
  ): SyncDiffFieldChange[] {
    const changes: SyncDiffFieldChange[] = [];
    const pairs: Array<[string, unknown, unknown]> = [
      ['layer', existing.layer, incoming.layer],
      ['name', existing.name, incoming.name],
      ['language', existing.language ?? null, incoming.language ?? null],
      ['repoUrl', existing.repoUrl ?? null, incoming.repoUrl ?? null],
      ['defaultPort', existing.defaultPort ?? null, incoming.defaultPort ?? null],
      ['byColor', existing.byColor ?? null, incoming.byColor ?? null],
      ['archType', existing.archType ?? null, incoming.archType ?? null],
      ['ratingScore', existing.ratingScore, incoming.ratingScore],
    ];
    for (const [field, oldValue, newValue] of pairs) {
      if (oldValue !== newValue) {
        changes.push({ field, oldValue, newValue });
      }
    }
    const oldTags = [...existing.scaleTags].sort().join(',');
    const newTags = [...incoming.scaleTags].sort().join(',');
    if (oldTags !== newTags) {
      changes.push({
        field: 'scaleTags',
        oldValue: existing.scaleTags,
        newValue: incoming.scaleTags,
      });
    }
    return changes;
  }

  private diffCombinationFields(
    existing: ValidatedCombination,
    incoming: ValidatedCombination,
  ): SyncDiffFieldChange[] {
    const changes: SyncDiffFieldChange[] = [];
    const pairs: Array<[string, unknown, unknown]> = [
      ['field', existing.field, incoming.field],
      ['name', existing.name, incoming.name],
      ['explain', existing.explain ?? null, incoming.explain ?? null],
      ['formula', existing.formula ?? null, incoming.formula ?? null],
      ['scale', existing.scale ?? null, incoming.scale ?? null],
      ['startUp', existing.startUp ?? null, incoming.startUp ?? null],
      ['damh', existing.damh ?? null, incoming.damh ?? null],
      ['datn', existing.datn ?? null, incoming.datn ?? null],
    ];
    for (const [field, oldValue, newValue] of pairs) {
      if (oldValue !== newValue) {
        changes.push({ field, oldValue, newValue });
      }
    }
    return changes;
  }

  private diffSkillNodeFields(
    existing: {
      pillar: string;
      category: string;
      title: string;
      byColor: string | null;
      sourcePath: string | null;
      contentMd: string;
      sortOrder: number;
    },
    incoming: ValidatedSkillNode,
  ): SyncDiffFieldChange[] {
    const changes: SyncDiffFieldChange[] = [];
    const pairs: Array<[string, unknown, unknown]> = [
      ['pillar', existing.pillar, incoming.pillar],
      ['category', existing.category, incoming.category],
      ['title', existing.title, incoming.title],
      ['byColor', existing.byColor ?? null, incoming.byColor ?? null],
      ['sourcePath', existing.sourcePath ?? null, incoming.sourcePath ?? null],
      ['sortOrder', existing.sortOrder, incoming.sortOrder],
    ];
    for (const [field, oldValue, newValue] of pairs) {
      if (oldValue !== newValue) {
        changes.push({ field, oldValue, newValue });
      }
    }
    if (existing.contentMd !== incoming.contentMd) {
      changes.push({
        field: 'contentMd',
        oldValue: `${existing.contentMd.length} chars`,
        newValue: `${incoming.contentMd.length} chars`,
      });
    }
    return changes;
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

  private async recordUnexpectedFailedSyncLog(
    triggeredById: string | undefined,
    error: unknown,
    durationMs: number,
    source: SyncSource,
    existingSyncLogId?: string,
  ): Promise<void> {
    if (
      typeof this.prisma.syncLog?.create !== 'function' &&
      typeof this.prisma.syncLog?.update !== 'function'
    ) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : undefined;
    const errorDetailsJson = {
      message,
      ...(code ? { code } : {}),
    };
    try {
      if (existingSyncLogId && typeof this.prisma.syncLog?.update === 'function') {
        await this.prisma.syncLog.update({
          where: { id: existingSyncLogId },
          data: {
            status: SyncStatus.FAILED,
            recordsProcessed: 0,
            errorDetailsJson,
            durationMs,
          },
        });
      } else {
        await this.prisma.syncLog.create({
          data: {
            source,
            status: SyncStatus.FAILED,
            triggeredById: triggeredById ?? null,
            recordsProcessed: 0,
            errorDetailsJson,
            durationMs,
          },
        });
      }
    } catch (logError) {
      this.logger.error(
        `Failed to persist unexpected SyncLog error record: ${
          logError instanceof Error ? logError.message : String(logError)
        }`,
      );
    }
  }

  private async recordFailedSyncLog(
    triggeredById: string | undefined,
    error: CmsValidationException,
    durationMs: number,
    source: SyncSource = SyncSource.GOOGLE_SHEETS,
    existingSyncLogId?: string,
  ): Promise<void> {
    try {
      if (existingSyncLogId && typeof this.prisma.syncLog?.update === 'function') {
        await this.prisma.syncLog.update({
          where: { id: existingSyncLogId },
          data: {
            status: SyncStatus.FAILED,
            recordsProcessed: 0,
            errorDetailsJson: error.errors as unknown as Prisma.InputJsonValue,
            durationMs,
          },
        });
      } else {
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
      }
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
        this.redisService.delByPrefix?.('skills:tree:nodes:'),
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
