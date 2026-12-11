import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBasicAuth,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  type AsyncSyncResult,
  type BackgroundSyncAcceptedResult,
  CmsSyncService,
  type SyncExecutionResult,
} from './cms-sync.service.js';
import {
  BackgroundSyncAcceptedDto,
  DeleteSyncLogsDto,
  DeleteSyncLogsResponseDto,
  QuerySyncLogsDto,
  SyncExecutionResponseDto,
  TriggerSyncDto,
} from './dto/cms-sync.dto.js';

async function executeSyncTrigger(
  cmsSyncService: CmsSyncService,
  user: AuthenticatedUser,
  dto: TriggerSyncDto,
  res: Response,
): Promise<SyncExecutionResult | AsyncSyncResult | BackgroundSyncAcceptedResult> {
  const overrides = {
    frameworkSheetId: dto.frameworkSheetId,
    knowledgeFolderId: dto.knowledgeFolderId,
    progLangFolderId: dto.progLangFolderId,
  };

  const scopeOptions = {
    ...(dto.sheetTabs !== undefined ? { sheetTabs: dto.sheetTabs } : {}),
    ...(dto.driveFolderKeys !== undefined ? { driveFolderKeys: dto.driveFolderKeys } : {}),
    ...(dto.driveFileIds !== undefined ? { driveFileIds: dto.driveFileIds } : {}),
  };

  if (dto.async) {
    res.status(HttpStatus.ACCEPTED);
    return cmsSyncService.enqueueAsyncSync(user.id, overrides, dto.source);
  }

  if (dto.dryRun) {
    res.status(HttpStatus.OK);
    return cmsSyncService.syncAll({
      triggeredById: user.id,
      dryRun: true,
      source: dto.source,
      ...overrides,
      ...scopeOptions,
    });
  }

  res.status(HttpStatus.ACCEPTED);
  return cmsSyncService.startBackgroundLiveSync({
    triggeredById: user.id,
    source: dto.source,
    ...overrides,
    ...scopeOptions,
  });
}

@ApiTags('Admin CMS Sync')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/admin/sync')
export class CmsController {
  constructor(private readonly cmsSyncService: CmsSyncService) {}

  @Get('sources')
  @ApiOperation({
    summary: 'List available Google Sheets tabs & Google Drive folders/files for selective CMS sync (Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Available Google Sheets tabs and Google Drive folders/files',
  })
  async getSyncSources() {
    return this.cmsSyncService.getAvailableSyncSources();
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  @ApiOperation({
    summary: 'Trigger 1-way readonly Google Sheets Framework & Drive CMS sync (Admin only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Synchronous CMS sync completed',
    type: SyncExecutionResponseDto,
  })
  @ApiResponse({
    status: 202,
    description: 'Background CMS sync started or queued',
    type: BackgroundSyncAcceptedDto,
  })
  @ApiResponse({
    status: 422,
    description: 'CMS validation failed; active snapshot preserved and error logged',
  })
  async triggerSync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TriggerSyncDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SyncExecutionResult | AsyncSyncResult | BackgroundSyncAcceptedResult> {
    return executeSyncTrigger(this.cmsSyncService, user, dto, res);
  }

  @Get('logs')
  @ApiOperation({ summary: 'Get paginated & filtered CMS sync execution logs (Admin only)' })
  @ApiResponse({ status: 200, description: 'Paginated sync logs with triggeredBy and snapshot summary' })
  async getSyncLogs(@Query() query: QuerySyncLogsDto) {
    return this.cmsSyncService.getSyncLogs(query);
  }

  @Get('logs/:id')
  @ApiOperation({ summary: 'Get single CMS sync execution log detail by UUID (Admin only)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Sync log detail' })
  @ApiResponse({ status: 404, description: 'Sync log not found' })
  async getSyncLogById(@Param('id', ParseUUIDPipe) id: string) {
    return this.cmsSyncService.getSyncLogById(id);
  }

  @Delete('logs')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk delete selected CMS sync logs (Admin only)' })
  @ApiResponse({
    status: 200,
    description: 'Deleted count returned',
    type: DeleteSyncLogsResponseDto,
  })
  async deleteSyncLogs(
    @Body() dto: DeleteSyncLogsDto,
  ): Promise<{ deletedCount: number }> {
    return this.cmsSyncService.deleteSyncLogs(dto.ids);
  }
}

@ApiTags('Admin CMS Sync')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/sync')
export class SyncTriggerController {
  constructor(private readonly cmsSyncService: CmsSyncService) {}

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('trigger')
  @ApiOperation({
    summary: 'Trigger 1-way readonly CMS sync (API_Endpoints alias for POST /api/v1/admin/sync)',
  })
  @ApiResponse({
    status: 200,
    description: 'Synchronous CMS sync completed',
    type: SyncExecutionResponseDto,
  })
  @ApiResponse({
    status: 202,
    description: 'Background CMS sync started or queued',
    type: BackgroundSyncAcceptedDto,
  })
  @ApiResponse({
    status: 422,
    description: 'CMS validation failed; active snapshot preserved and error logged',
  })
  async triggerSync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TriggerSyncDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SyncExecutionResult | AsyncSyncResult | BackgroundSyncAcceptedResult> {
    return executeSyncTrigger(this.cmsSyncService, user, dto, res);
  }
}
