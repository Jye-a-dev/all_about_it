import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { DriveSyncStats, SyncSourceScope } from '../cms.types.js';

export class TriggerSyncDto {
  @ApiPropertyOptional({
    description: 'Sync scope: all (Sheets + Drive), sheets only, or drive only',
    enum: ['all', 'sheets', 'drive'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'sheets', 'drive'])
  source?: SyncSourceScope;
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

  @ApiPropertyOptional({
    description: 'Override Google Sheets Framework ID for this sync run (Request Body -> .env -> Auto-Discovery)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  frameworkSheetId?: string;

  @ApiPropertyOptional({
    description: 'Override Google Drive Knowledge folder ID for this sync run',
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  knowledgeFolderId?: string;

  @ApiPropertyOptional({
    description: 'Override Google Drive Programming_Language folder ID for this sync run',
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  progLangFolderId?: string;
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

  @ApiPropertyOptional({
    description: 'Detailed statistics for Google Drive Knowledge & Programming_Language sync',
  })
  driveStats?: DriveSyncStats;
}

export class AsyncSyncAcceptedDto {
  @ApiProperty()
  queued!: boolean;

  @ApiProperty()
  jobId!: string;

  @ApiProperty()
  queue!: string;
}
