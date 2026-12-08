import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Logger, Module, type OnModuleInit, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ConnectionOptions, Queue } from 'bullmq';
import { CmsModule } from '../cms/cms.module.js';
import type { EnvConfig } from '../config/env.validation.js';
import { extractRedisErrorReason } from '../redis/redis.service.js';
import { CmsSyncProcessor } from './cms-sync.processor.js';
import { CMS_SYNC_QUEUE } from './queue.constants.js';

function buildBullConnection(redisUrl: string, isProduction: boolean): ConnectionOptions {
  const parsed = new URL(redisUrl);
  const dbPath = parsed.pathname.replace('/', '');
  const db = dbPath ? Number.parseInt(dbPath, 10) : 0;

  return {
    host: parsed.hostname,
    ...(parsed.port ? { port: Number.parseInt(parsed.port, 10) } : {}),
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    db: Number.isNaN(db) ? 0 : db,
    family: 4,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    enableOfflineQueue: false,
    retryStrategy: (times: number) =>
      isProduction ? Math.min(times * 1000, 15000) : Math.min(times * 5000, 30000),
    ...(parsed.protocol === 'rediss:' ? { tls: { rejectUnauthorized: true } } : {}),
  };
}

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => {
        const redisUrl = configService.get('REDIS_URL', { infer: true });
        const nodeEnv =
          configService.get('NODE_ENV', { infer: true }) ??
          process.env.NODE_ENV ??
          'development';
        const isProduction = nodeEnv === 'production';

        return {
          connection: buildBullConnection(redisUrl, isProduction),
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
    forwardRef(() => CmsModule),
  ],
  providers: [CmsSyncProcessor],
  exports: [BullModule],
})
export class QueueModule implements OnModuleInit {
  private readonly logger = new Logger(QueueModule.name);
  private hasLoggedQueueError = false;
  private isQueueListenerAttached = false;

  constructor(@InjectQueue(CMS_SYNC_QUEUE) private readonly cmsSyncQueue: Queue) {
    this.attachQueueListeners();
  }

  onModuleInit(): void {
    this.attachQueueListeners();
  }

  private attachQueueListeners(): void {
    if (this.isQueueListenerAttached) {
      return;
    }
    this.isQueueListenerAttached = true;

    this.cmsSyncQueue.on('error', (error: unknown) => {
      if (this.hasLoggedQueueError) {
        return;
      }
      this.hasLoggedQueueError = true;
      const reason = extractRedisErrorReason(error);
      this.logger.warn(`BullMQ queue "${CMS_SYNC_QUEUE}" unavailable (${reason}).`);
    });
  }
}
