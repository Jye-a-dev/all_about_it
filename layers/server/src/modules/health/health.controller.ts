import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { EnvConfig } from '../../config/env.validation.js';

export class HealthStatus {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: 12 })
  uptime!: number;

  @ApiProperty({ example: 'development' })
  environment!: EnvConfig['NODE_ENV'];

  @ApiProperty({ example: '2026-11-27T00:00:00.000Z' })
  timestamp!: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  @Get()
  @ApiOperation({ summary: 'Check service health status' })
  @ApiResponse({ status: 200, description: 'Service is healthy', type: HealthStatus })
  check(): HealthStatus {
    return {
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      environment: this.configService.get('NODE_ENV', { infer: true }),
      timestamp: new Date().toISOString(),
    };
  }
}
