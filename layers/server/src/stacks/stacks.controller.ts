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
import { Role, type TechStack } from '@prisma/client';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import {
  CreateTechStackDto,
  QueryTechStacksDto,
  UpdateTechStackDto,
} from './dto/stacks.dto.js';
import { type PaginatedStacksResult, StacksService } from './stacks.service.js';

@ApiTags('Stacks')
@Controller('v1/stacks')
export class StacksController {
  constructor(private readonly stacksService: StacksService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List tech stacks with optional filters and pagination (Public)' })
  @ApiResponse({ status: 200, description: 'Paginated list of tech stacks' })
  async findAll(@Query() query: QueryTechStacksDto): Promise<PaginatedStacksResult> {
    return this.stacksService.findAll(query);
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get tech stack details by UUID or slug (Public)' })
  @ApiParam({ name: 'idOrSlug', description: 'TechStack UUID or kebab-case slug' })
  @ApiResponse({ status: 200, description: 'TechStack found' })
  @ApiResponse({ status: 404, description: 'TechStack not found' })
  async findOne(@Param('idOrSlug') idOrSlug: string): Promise<TechStack> {
    return this.stacksService.findOne(idOrSlug);
  }

  @ApiBearerAuth('access-token')
  @Roles(Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Create a new tech stack in PostgreSQL (Admin only)' })
  @ApiResponse({ status: 201, description: 'TechStack created' })
  @ApiResponse({ status: 400, description: 'Validation error (invalid port, repoUrl, or layer)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Admin role required)' })
  @ApiResponse({ status: 409, description: 'Conflict (slug already exists)' })
  async create(@Body() dto: CreateTechStackDto): Promise<TechStack> {
    return this.stacksService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @Roles(Role.ADMIN)
  @Put(':id')
  @ApiOperation({ summary: 'Update an existing tech stack in PostgreSQL (Admin only)' })
  @ApiParam({ name: 'id', description: 'TechStack UUID' })
  @ApiResponse({ status: 200, description: 'TechStack updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Admin role required)' })
  @ApiResponse({ status: 404, description: 'TechStack not found' })
  @ApiResponse({ status: 409, description: 'Conflict (slug already exists)' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTechStackDto,
  ): Promise<TechStack> {
    return this.stacksService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @Roles(Role.ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete (archive) a tech stack in PostgreSQL (Admin only)' })
  @ApiParam({ name: 'id', description: 'TechStack UUID' })
  @ApiResponse({ status: 200, description: 'TechStack archived (isActive=false)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Admin role required)' })
  @ApiResponse({ status: 404, description: 'TechStack not found' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<TechStack> {
    return this.stacksService.softDelete(id);
  }
}
