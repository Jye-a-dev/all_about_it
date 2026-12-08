import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('DATABASE_URL is not set; skipping eager Prisma connection.');
      return;
    }

    try {
      await this.$connect();
    } catch (error) {
      this.logger.warn(
        `Initial Prisma connection failed (health endpoint will report down): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = performance.now();
    try {
      await this.$queryRaw`SELECT 1`;
      return {
        ok: true,
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    } catch {
      return {
        ok: false,
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    }
  }
}
