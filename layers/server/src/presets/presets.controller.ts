import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type Preset, Role } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CreatePresetDto, QueryPresetsDto, UpdatePresetDto } from './dto/presets.dto.js';
import { PresetsService } from './presets.service.js';

@ApiTags('Presets')
@ApiBearerAuth('access-token')
@Roles(Role.MEMBER, Role.CONTRIBUTOR, Role.ADMIN)
@Controller('v1/presets')
export class PresetsController {
  constructor(private readonly presetsService: PresetsService) {}

  @Get()
  @ApiOperation({ summary: 'List architecture presets owned by the authenticated user' })
  @ApiResponse({ status: 200, description: 'List of user-owned presets ordered by updatedAt desc' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryPresetsDto,
  ): Promise<Preset[]> {
    return this.presetsService.findAllForUser(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get preset details by UUID (owner only)' })
  @ApiParam({ name: 'id', description: 'Preset UUID' })
  @ApiResponse({ status: 200, description: 'Preset found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (ownership mismatch)' })
  @ApiResponse({ status: 404, description: 'Preset not found' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Preset> {
    return this.presetsService.findOneForUser(id, user);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post()
  @ApiOperation({ summary: 'Create a new architecture preset for the authenticated user' })
  @ApiResponse({ status: 201, description: 'Preset created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 422, description: 'Invalid or inactive stackSlug in selectedLayersJson' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePresetDto,
  ): Promise<Preset> {
    return this.presetsService.create(user, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Put(':id')
  @ApiOperation({ summary: 'Update an existing architecture preset (owner only)' })
  @ApiParam({ name: 'id', description: 'Preset UUID' })
  @ApiResponse({ status: 200, description: 'Preset updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (ownership mismatch)' })
  @ApiResponse({ status: 404, description: 'Preset not found' })
  @ApiResponse({ status: 422, description: 'Invalid or inactive stackSlug in selectedLayersJson' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePresetDto,
  ): Promise<Preset> {
    return this.presetsService.update(id, user, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Delete(':id')
  @ApiOperation({ summary: 'Delete an architecture preset (owner only)' })
  @ApiParam({ name: 'id', description: 'Preset UUID' })
  @ApiResponse({ status: 200, description: 'Preset deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (ownership mismatch)' })
  @ApiResponse({ status: 404, description: 'Preset not found' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Preset> {
    return this.presetsService.remove(id, user);
  }
}
