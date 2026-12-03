import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ConnectionOptions } from 'bullmq';
import type { EnvConfig } from '../config/env.validation.js';
import { CmsSyncProcessor } from './cms-sync.processor.js';
import { CMS_SYNC_QUEUE } from './queue.constants.js';

function buildBullConnection(redisUrl: string): ConnectionOptions {
  const parsed = new URL(redisUrl);
  const dbPath = parsed.pathname.replace('/', '');
  const db = dbPath ? Number.parseInt(dbPath, 10) : 0;

  return {
    host: parsed.hostname,
    ...(parsed.port ? { port: Number.parseInt(parsed.port, 10) } : {}),
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    db: Number.isNaN(db) ? 0 : db,
    maxRetriesPerRequest: null,
    ...(parsed.protocol === 'rediss:' ? { tls: { rejectUnauthorized: true } } : {}),
  };
}

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => {
        const redisUrl = configService.get('REDIS_URL', { infer: true });
        return {
          connection: buildBullConnection(redisUrl),
          defaultJobOptions: {
            removeOnComplete: 100,
            removeOnFail: 500,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 2000,
            },
          },
        };
      },
    }),
    BullModule.registerQueue({
      name: CMS_SYNC_QUEUE,
    }),
  ],
  providers: [CmsSyncProcessor],
  exports: [BullModule],
})
export class QueueModule {}
