import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, Optional, forwardRef } from '@nestjs/common';
import type { Job } from 'bullmq';
import { CmsSyncService } from '../cms/cms-sync.service.js';
import {
  CMS_SYNC_QUEUE,
  type CmsSyncJobData,
  type CmsSyncJobName,
  type CmsSyncJobResult,
} from './queue.constants.js';

@Processor(CMS_SYNC_QUEUE)
export class CmsSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(CmsSyncProcessor.name);
  private hasLoggedWorkerError = false;

  constructor(
    @Optional()
    @Inject(forwardRef(() => CmsSyncService))
    private readonly cmsSyncService?: CmsSyncService,
  ) {
    super();
  }

  @OnWorkerEvent('error')
  onWorkerError(error: Error): void {
    if (this.hasLoggedWorkerError) {
      return;
    }
    this.hasLoggedWorkerError = true;
    const reason = error.message || error.name || 'connection error';
    this.logger.warn(`BullMQ worker "${CMS_SYNC_QUEUE}" unavailable (${reason}).`);
  }

  @OnWorkerEvent('ready')
  onWorkerReady(): void {
    if (this.hasLoggedWorkerError) {
      this.logger.log(`BullMQ worker "${CMS_SYNC_QUEUE}" connected`);
    }
    this.hasLoggedWorkerError = false;
  }

  async process(
    job: Job<CmsSyncJobData, CmsSyncJobResult, CmsSyncJobName>,
  ): Promise<CmsSyncJobResult> {
    const processedAt = new Date().toISOString();
    this.logger.log(`Processing job ${job.name} (id=${job.id ?? 'unknown'})`);

    switch (job.name) {
      case 'test-ping':
        return {
          ok: true,
          jobName: job.name,
          jobId: job.id,
          processedAt,
          message: 'BullMQ cms-sync-queue test-ping completed',
        };
      case 'sync-sheets':
      case 'sync-drive': {
        if (!this.cmsSyncService) {
          return {
            ok: true,
            jobName: job.name,
            jobId: job.id,
            processedAt,
            message: `${job.name} job received by worker`,
          };
        }
        const triggeredById =
          job.data?.triggeredBy && job.data.triggeredBy !== 'cron'
            ? job.data.triggeredBy
            : undefined;
        const jobPayload = job.data?.payload ?? {};
        const source =
          job.name === 'sync-drive'
            ? 'drive'
            : jobPayload.source === 'sheets' || jobPayload.source === 'drive'
              ? jobPayload.source
              : 'all';
        const result = await this.cmsSyncService.syncAll({
          triggeredById,
          source,
          frameworkSheetId:
            typeof jobPayload.frameworkSheetId === 'string'
              ? jobPayload.frameworkSheetId
              : undefined,
          knowledgeFolderId:
            typeof jobPayload.knowledgeFolderId === 'string'
              ? jobPayload.knowledgeFolderId
              : undefined,
          progLangFolderId:
            typeof jobPayload.progLangFolderId === 'string'
              ? jobPayload.progLangFolderId
              : undefined,
        });
        return {
          ok: true,
          jobName: job.name,
          jobId: job.id,
          processedAt,
          message: `${job.name} completed (${result.recordsProcessed} records, snapshot=${result.snapshotId ?? 'dry-run'})`,
        };
      }
      default: {
        const exhaustiveCheck: never = job.name;
        throw new Error(`Unsupported CMS sync job: ${String(exhaustiveCheck)}`);
      }
    }
  }
}
