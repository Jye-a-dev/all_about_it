export const CMS_SYNC_QUEUE = 'cms-sync-queue';

export type CmsSyncJobName = 'test-ping' | 'sync-sheets' | 'sync-drive';

export interface CmsSyncJobData {
  triggeredBy?: string;
  timestamp?: string;
  payload?: Record<string, unknown>;
}

export interface CmsSyncJobResult {
  ok: boolean;
  jobName: CmsSyncJobName;
  jobId?: string;
  processedAt: string;
  message: string;
}
