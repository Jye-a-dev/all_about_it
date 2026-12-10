import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  type AdminDashboardStats,
  AdminService,
  type AdminUserRecord,
  type PaginatedAdminUsersResult,
} from './admin.service.js';
import { QueryAdminUsersDto, UpdateUserRoleDto } from './dto/admin.dto.js';
import { TelemetryService, type TelemetrySyncResult } from './telemetry.service.js';

@ApiTags('Admin')
@ApiBearerAuth('access-token')
@ApiBasicAuth('dev-basic')
@Roles(Role.ADMIN)
@Controller('v1/admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly telemetryService: TelemetryService,
  ) {}

  @Get('users')
  @ApiOperation({ summary: 'List users with pagination, role filter, and search (Admin only)' })
  @ApiResponse({ status: 200, description: 'Paginated user list without encrypted tokens' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Admin role required' })
  async listUsers(@Query() query: QueryAdminUsersDto): Promise<PaginatedAdminUsersResult> {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get user detail by UUID (Admin only)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'User detail without encrypted tokens' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserById(@Param('id', ParseUUIDPipe) id: string): Promise<AdminUserRecord> {
    return this.adminService.getUserById(id);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Update user role with anti-self-lockout protection (Admin only)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'User role updated' })
  @ApiResponse({ status: 400, description: 'Self-demotion or last-admin demotion blocked' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async updateUserRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<AdminUserRecord> {
    return this.adminService.updateUserRole(id, dto, currentUser.id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get Admin Dashboard overview statistics (Admin only)' })
  @ApiResponse({ status: 200, description: 'System counts, active registry hash, and last sync' })
  async getDashboardStats(): Promise<AdminDashboardStats> {
    return this.adminService.getDashboardStats();
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('telemetry/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync GitHub repository telemetry (stars, lastCommitAt, isStale) for active TechStacks (Admin only)' })
  @ApiResponse({ status: 200, description: 'GitHub telemetry sync summary' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Admin role required' })
  async syncTelemetry(@CurrentUser() user: AuthenticatedUser): Promise<TelemetrySyncResult> {
    return this.telemetryService.syncGithubTelemetry(user.id);
  }
}
