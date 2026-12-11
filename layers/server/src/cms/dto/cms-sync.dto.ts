import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SyncSource, SyncStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { DriveFolderKey, DriveSyncStats, SyncDiffResult, SyncSourceScope } from '../cms.types.js';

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

  @ApiPropertyOptional({
    description: 'Optional list of Google Sheets tab names to sync (empty array skips Google Sheets)',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(128, { each: true })
  sheetTabs?: string[];

  @ApiPropertyOptional({
    description: 'Optional list of Google Drive folder keys to sync in full',
    enum: ['knowledge', 'programming_language'],
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @IsIn(['knowledge', 'programming_language'], { each: true })
  driveFolderKeys?: DriveFolderKey[];

  @ApiPropertyOptional({
    description: 'Optional list of specific Google Drive file IDs to sync',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(256, { each: true })
  driveFileIds?: string[];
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

  @ApiPropertyOptional({
    description: 'Diff summary and item-level changes (Adding / Changing / Removing) against current DB state',
  })
  diff?: SyncDiffResult;
}

export class AsyncSyncAcceptedDto {
  @ApiProperty()
  queued!: boolean;

  @ApiProperty()
  jobId!: string;

  @ApiProperty()
  queue!: string;
}

export class BackgroundSyncAcceptedDto {
  @ApiProperty()
  syncLogId!: string;

  @ApiProperty({ enum: SyncStatus, example: SyncStatus.RUNNING })
  status!: SyncStatus;

  @ApiProperty({ example: false })
  dryRun!: boolean;
}

export class QuerySyncLogsDto {
  @ApiPropertyOptional({ description: 'Page number (1-indexed)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page (max 100)', default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Filter by sync source', enum: SyncSource })
  @IsOptional()
  @IsEnum(SyncSource)
  source?: SyncSource;

  @ApiPropertyOptional({ description: 'Filter by sync status', enum: SyncStatus })
  @IsOptional()
  @IsEnum(SyncStatus)
  status?: SyncStatus;
}

export class DeleteSyncLogsDto {
  @ApiProperty({
    description: 'Array of SyncLog UUIDs (v4) to delete',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  ids!: string[];
}

export class DeleteSyncLogsResponseDto {
  @ApiProperty({ example: 3 })
  deletedCount!: number;
}
