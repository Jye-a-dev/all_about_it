import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
  QueryTechStacksDto,
  UpdateStackDetailDto,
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
  @ApiOperation({ summary: 'Blocked: TechStacks are managed in Google Sheets (Admin only)' })
  @ApiResponse({ status: 403, description: 'Forbidden (Managed in Google Sheets)' })
  async create(): Promise<TechStack> {
    return this.stacksService.create();
  }

  @ApiBearerAuth('access-token')
  @Roles(Role.ADMIN)
  @Put(':id')
  @Patch(':id')
  @ApiOperation({ summary: 'Update extended detail fields for a tech stack (Admin only)' })
  @ApiParam({ name: 'id', description: 'TechStack UUID' })
  @ApiResponse({ status: 200, description: 'TechStack detail updated' })
  @ApiResponse({ status: 400, description: 'Validation error (root fields are locked)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Admin role required)' })
  @ApiResponse({ status: 404, description: 'TechStack not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStackDetailDto,
  ): Promise<TechStack> {
    return this.stacksService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @Roles(Role.ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Blocked: TechStacks are managed in Google Sheets (Admin only)' })
  @ApiResponse({ status: 403, description: 'Forbidden (Managed in Google Sheets)' })
  async remove(): Promise<TechStack> {
    return this.stacksService.softDelete();
  }
}
