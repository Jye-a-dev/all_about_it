import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBasicAuth,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { type AsyncSyncResult, CmsSyncService, type SyncExecutionResult } from './cms-sync.service.js';
import {
  AsyncSyncAcceptedDto,
  SyncExecutionResponseDto,
  TriggerSyncDto,
} from './dto/cms-sync.dto.js';

@ApiTags('Admin CMS Sync')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/admin/sync')
export class CmsController {
  constructor(private readonly cmsSyncService: CmsSyncService) {}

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
    const overrides = {
      frameworkSheetId: dto.frameworkSheetId,
      knowledgeFolderId: dto.knowledgeFolderId,
      progLangFolderId: dto.progLangFolderId,
    };

    if (dto.async) {
      res.status(HttpStatus.ACCEPTED);
      return this.cmsSyncService.enqueueAsyncSync(user.id, overrides, dto.source);
    }

    res.status(HttpStatus.OK);
    return this.cmsSyncService.syncAll({
      triggeredById: user.id,
      dryRun: dto.dryRun,
      source: dto.source,
      ...overrides,
    });
  }

  @Get('logs')
  @ApiOperation({ summary: 'Get recent CMS sync execution logs (Admin only)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiResponse({ status: 200, description: 'Recent sync logs with error coordinates if failed' })
  async getSyncLogs(@Query('limit') limitRaw?: string) {
    const parsed = limitRaw ? Number.parseInt(limitRaw, 10) : 20;
    const limit = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
    return this.cmsSyncService.getRecentSyncLogs(limit);
  }
}
