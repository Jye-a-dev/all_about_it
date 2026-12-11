import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ExportDriveDto, ExportGithubDto } from './dto/export.dto.js';
import { DriveExportService } from './drive-export.service.js';
import type {
  DriveAuthUrlResult,
  DriveExportResult,
  GithubExportResult,
} from './export.types.js';
import { GithubExportService } from './github-export.service.js';

@ApiTags('Export')
@ApiBearerAuth('access-token')
@Roles(Role.MEMBER, Role.CONTRIBUTOR, Role.ADMIN)
@Controller('v1/export')
export class ExportController {
  constructor(
    private readonly githubExportService: GithubExportService,
    private readonly driveExportService: DriveExportService,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('github')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Export preset blueprint files into a new GitHub repository',
  })
  @ApiResponse({ status: 200, description: 'Repository created and blueprint files committed' })
  @ApiResponse({ status: 400, description: 'Validation error or GitHub account not linked' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Ownership mismatch or insufficient GitHub scope' })
  @ApiResponse({ status: 404, description: 'Preset not found' })
  @ApiResponse({ status: 409, description: 'GitHub repository already exists' })
  async exportToGithub(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExportGithubDto,
  ): Promise<GithubExportResult> {
    return this.githubExportService.exportToGithub(user, dto);
  }

  @Get('drive/auth-url')
  @ApiOperation({
    summary: 'Generate Google OAuth2 authorization URL scoped strictly to drive.file',
  })
  @ApiResponse({ status: 200, description: 'OAuth2 authorization URL generated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getDriveAuthUrl(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DriveAuthUrlResult> {
    return this.driveExportService.createDriveAuthUrl(user);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('drive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Export preset blueprint files into personal Google Drive (drive.file scope)',
  })
  @ApiResponse({ status: 200, description: 'Folder created and blueprint files uploaded' })
  @ApiResponse({ status: 400, description: 'Validation error or GOOGLE_DRIVE_AUTH_REQUIRED' })
  @ApiResponse({ status: 401, description: 'Unauthorized or Google Drive token expired' })
  @ApiResponse({ status: 403, description: 'Ownership mismatch' })
  @ApiResponse({ status: 404, description: 'Preset not found' })
  async exportToDrive(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExportDriveDto,
  ): Promise<DriveExportResult> {
    return this.driveExportService.exportToDrive(user, dto);
  }
}
