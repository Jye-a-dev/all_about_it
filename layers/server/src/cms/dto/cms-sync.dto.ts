import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class TriggerSyncDto {
  @ApiPropertyOptional({
    description: 'Validate and parse CMS data without writing to DB or Redis',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @ApiPropertyOptional({
    description: 'Enqueue sync job to BullMQ cms-sync-queue and return 202 Accepted',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  async?: boolean;
}

export class SyncExecutionResponseDto {
  @ApiProperty()
  versionHash!: string;

  @ApiProperty({ nullable: true })
  snapshotId!: string | null;

  @ApiProperty()
  recordsProcessed!: number;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty()
  dryRun!: boolean;
}

export class AsyncSyncAcceptedDto {
  @ApiProperty()
  queued!: boolean;

  @ApiProperty()
  jobId!: string;

  @ApiProperty()
  queue!: string;
}
