import type { Job } from 'bullmq';
import { describe, expect, it } from 'vitest';
import { CmsSyncProcessor } from './cms-sync.processor.js';
import type { CmsSyncJobData, CmsSyncJobName, CmsSyncJobResult } from './queue.constants.js';

describe('CmsSyncProcessor', () => {
  const processor = new CmsSyncProcessor();

  it('processes test-ping job', async () => {
    const job = { id: 'job-1', name: 'test-ping', data: {} } as Job<
      CmsSyncJobData,
      CmsSyncJobResult,
      CmsSyncJobName
    >;
    const result = await processor.process(job);
    expect(result.ok).toBe(true);
    expect(result.jobName).toBe('test-ping');
    expect(result.jobId).toBe('job-1');
  });

  it('processes sync-sheets and sync-drive jobs', async () => {
    const sheetsJob = { id: 'job-2', name: 'sync-sheets', data: {} } as Job<
      CmsSyncJobData,
      CmsSyncJobResult,
      CmsSyncJobName
    >;
    const driveJob = { id: 'job-3', name: 'sync-drive', data: {} } as Job<
      CmsSyncJobData,
      CmsSyncJobResult,
      CmsSyncJobName
    >;

    const sheetsRes = await processor.process(sheetsJob);
    const driveRes = await processor.process(driveJob);

    expect(sheetsRes.ok).toBe(true);
    expect(sheetsRes.jobName).toBe('sync-sheets');
    expect(driveRes.ok).toBe(true);
    expect(driveRes.jobName).toBe('sync-drive');
  });
});
