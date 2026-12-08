import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../auth/decorators/public.decorator.js';
import type { EnvConfig } from '../../config/env.validation.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';

export type DependencyState = 'up' | 'down';

export class HealthServicesStatus {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  database!: DependencyState;

  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  redis!: DependencyState;
}

export class HealthStatus {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: 12 })
  uptime!: number;

  @ApiProperty({ example: 'development' })
  environment!: EnvConfig['NODE_ENV'];

  @ApiProperty({ example: '2026-11-27T00:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ type: HealthServicesStatus })
  services!: HealthServicesStatus;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Check service, database, and Redis health status' })
  @ApiResponse({ status: 200, description: 'Service health status', type: HealthStatus })
  async check(): Promise<HealthStatus> {
    const [dbPing, redisPing] = await Promise.all([
      this.prismaService.ping(),
      this.redisService.ping(),
    ]);

    const database: DependencyState = dbPing.ok ? 'up' : 'down';
    const redis: DependencyState = redisPing.ok ? 'up' : 'down';
    const status = database === 'up' && redis === 'up' ? 'ok' : 'degraded';

    return {
      status,
      uptime: Math.floor(process.uptime()),
      environment: this.configService.get('NODE_ENV', { infer: true }),
      timestamp: new Date().toISOString(),
      services: {
        database,
        redis,
      },
    };
  }
}
