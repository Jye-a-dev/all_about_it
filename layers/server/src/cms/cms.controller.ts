import {
  Body,
  Controller,
  Get,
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
import { type AsyncSyncResult, CmsSyncService, type SyncExecutionResult } from './cms-sync.service.js';
import {
  AsyncSyncAcceptedDto,
  QuerySyncLogsDto,
  SyncExecutionResponseDto,
  TriggerSyncDto,
} from './dto/cms-sync.dto.js';

async function executeSyncTrigger(
  cmsSyncService: CmsSyncService,
  user: AuthenticatedUser,
  dto: TriggerSyncDto,
  res: Response,
): Promise<SyncExecutionResult | AsyncSyncResult> {
  const overrides = {
    frameworkSheetId: dto.frameworkSheetId,
    knowledgeFolderId: dto.knowledgeFolderId,
    progLangFolderId: dto.progLangFolderId,
  };

  if (dto.async) {
    res.status(HttpStatus.ACCEPTED);
    return cmsSyncService.enqueueAsyncSync(user.id, overrides, dto.source);
  }

  res.status(HttpStatus.OK);
  return cmsSyncService.syncAll({
    triggeredById: user.id,
    dryRun: dto.dryRun,
    source: dto.source,
    ...overrides,
  });
}

@ApiTags('Admin CMS Sync')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/admin/sync')
export class CmsController {
  constructor(private readonly cmsSyncService: CmsSyncService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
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
    description: 'Asynchronous CMS sync job queued on BullMQ cms-sync-queue',
    type: AsyncSyncAcceptedDto,
  })
  @ApiResponse({
    status: 422,
    description: 'CMS validation failed; active snapshot preserved and error logged',
  })
  async triggerSync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TriggerSyncDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SyncExecutionResult | AsyncSyncResult> {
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
}

@ApiTags('Admin CMS Sync')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/sync')
export class SyncTriggerController {
  constructor(private readonly cmsSyncService: CmsSyncService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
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
    description: 'Asynchronous CMS sync job queued on BullMQ cms-sync-queue',
    type: AsyncSyncAcceptedDto,
  })
  @ApiResponse({
    status: 422,
    description: 'CMS validation failed; active snapshot preserved and error logged',
  })
  async triggerSync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TriggerSyncDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SyncExecutionResult | AsyncSyncResult> {
    return executeSyncTrigger(this.cmsSyncService, user, dto, res);
  }
}
