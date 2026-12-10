import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../auth/decorators/public.decorator.js';
import type { EnvConfig } from '../../config/env.validation.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';

export type DependencyState = 'up' | 'down';

export class HealthCheckDetailDto {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  status!: DependencyState;

  @ApiProperty({ example: 1.25 })
  latencyMs!: number;
}

export class HealthChecksDto {
  @ApiProperty({ type: HealthCheckDetailDto })
  database!: HealthCheckDetailDto;

  @ApiProperty({ type: HealthCheckDetailDto })
  redis!: HealthCheckDetailDto;
}

export class HealthServicesStatus {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  database!: DependencyState;

  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  redis!: DependencyState;
}

export class HealthStatus {
  @ApiProperty({ enum: ['ok', 'degraded', 'error'], example: 'ok' })
  status!: 'ok' | 'degraded' | 'error';

  @ApiProperty({ example: 'server' })
  layer!: 'server';

  @ApiProperty({ example: 'allaboutit-server' })
  service!: string;

  @ApiProperty({ example: '2026-11-27T00:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ example: 12 })
  uptimeSec!: number;

  @ApiProperty({ example: 12 })
  uptime!: number;

  @ApiProperty({ example: 'development' })
  environment!: EnvConfig['NODE_ENV'];

  @ApiProperty({ type: HealthChecksDto })
  checks!: HealthChecksDto;

  @ApiProperty({ type: HealthServicesStatus })
  services!: HealthServicesStatus;
}

@ApiTags('Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prismaService: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Check service, database, and Redis health status' })
  @ApiResponse({ status: 200, description: 'Service and dependencies healthy', type: HealthStatus })
  @ApiResponse({ status: 503, description: 'One or more dependencies degraded', type: HealthStatus })
  async check(@Res({ passthrough: true }) res?: Response): Promise<HealthStatus> {
    const [dbPing, redisPing] = await Promise.all([
      this.prismaService.ping(),
      this.redisService.ping(),
    ]);

    const database: DependencyState = dbPing.ok ? 'up' : 'down';
    const redis: DependencyState = redisPing.ok ? 'up' : 'down';
    const allHealthy = database === 'up' && redis === 'up';
    const status = allHealthy ? 'ok' : 'degraded';
    const uptimeSec = Math.floor(process.uptime());

    res?.status(allHealthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      status,
      layer: 'server',
      service: 'allaboutit-server',
      timestamp: new Date().toISOString(),
      uptimeSec,
      uptime: uptimeSec,
      environment: this.configService.get('NODE_ENV', { infer: true }),
      checks: {
        database: { status: database, latencyMs: dbPing.latencyMs },
        redis: { status: redis, latencyMs: redisPing.latencyMs },
      },
      services: {
        database,
        redis,
      },
    };
  }
}
