import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  CMS_SYNC_QUEUE,
  type CmsSyncJobData,
  type CmsSyncJobName,
  type CmsSyncJobResult,
} from './queue.constants.js';

@Processor(CMS_SYNC_QUEUE)
export class CmsSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(CmsSyncProcessor.name);

  process(
    job: Job<CmsSyncJobData, CmsSyncJobResult, CmsSyncJobName>,
  ): Promise<CmsSyncJobResult> {
    const processedAt = new Date().toISOString();
    this.logger.log(`Processing job ${job.name} (id=${job.id ?? 'unknown'})`);

    switch (job.name) {
      case 'test-ping':
        return Promise.resolve({
          ok: true,
          jobName: job.name,
          jobId: job.id,
          processedAt,
          message: 'BullMQ cms-sync-queue test-ping completed',
        });
      case 'sync-sheets':
        return Promise.resolve({
          ok: true,
          jobName: job.name,
          jobId: job.id,
          processedAt,
          message: 'sync-sheets job received by worker',
        });
      case 'sync-drive':
        return Promise.resolve({
          ok: true,
          jobName: job.name,
          jobId: job.id,
          processedAt,
          message: 'sync-drive job received by worker',
        });
      default: {
        const exhaustiveCheck: never = job.name;
        return Promise.reject(
          new Error(`Unsupported CMS sync job: ${String(exhaustiveCheck)}`),
        );
      }
    }
  }
}
