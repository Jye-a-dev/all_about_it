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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthenticatedUser } from '../../auth/auth.types.js';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import {
  QuerySkillTreeDto,
  UpdateSkillNodeDetailDto,
  UpdateSkillProgressDto,
} from './dto/skills.dto.js';
import { SkillsService } from './skills.service.js';
import {
  SkillNodeDetail,
  SkillTreeResponse,
  UpdateSkillProgressResponse,
} from './skills.types.js';
import { Public } from '../../auth/decorators/public.decorator.js';

@ApiTags('Skills')
@Controller('v1/skills')
export class SkillsController {
  constructor(private readonly skillsService: SkillsService) {}

  @Public()
  @Get('tree')
  @ApiOperation({
    summary: 'Get global shared hierarchical skill tree (publicly accessible)',
  })
  @ApiResponse({
    status: 200,
    description: 'Hierarchical skill tree grouped by track',
  })
  async getTree(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: QuerySkillTreeDto,
  ): Promise<SkillTreeResponse> {
    return this.skillsService.getSkillTree(user?.id, query);
  }

  @Public()
  @Get('nodes/:idOrSlug')
  @ApiOperation({
    summary: 'Get full detail for a skill node by UUID or slug',
  })
  @ApiResponse({ status: 200, description: 'Skill node detail' })
  @ApiResponse({ status: 404, description: 'SkillNode not found' })
  async getNodeDetail(
    @Param('idOrSlug') idOrSlug: string,
  ): Promise<SkillNodeDetail> {
    return this.skillsService.getSkillNodeDetail(idOrSlug);
  }

  @Put('progress')
  @ApiBearerAuth('access-token')
  @Roles(Role.MEMBER, Role.CONTRIBUTOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Self-mark a skill node as completed or uncompleted (no quiz or checkpoint gate)',
  })
  @ApiResponse({
    status: 200,
    description: 'User skill progress updated and overall summary recalculated',
  })
  @ApiResponse({ status: 400, description: 'Validation error (invalid UUID or boolean)' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'SkillNode not found' })
  async updateProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSkillProgressDto,
  ): Promise<UpdateSkillProgressResponse> {
    return this.skillsService.updateProgress(user.id, dto);
  }
}

@ApiTags('Admin Skills')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN)
@Controller('v1/admin/skills')
export class AdminSkillsController {
  constructor(private readonly skillsService: SkillsService) {}

  @Post('nodes')
  @ApiOperation({ summary: 'Blocked: SkillNodes are managed in Google Drive (Admin only)' })
  @ApiResponse({ status: 403, description: 'Forbidden (Managed in Google Drive)' })
  async createNode(): Promise<SkillNodeDetail> {
    return this.skillsService.createSkillNode();
  }

  @Patch('nodes/:id')
  @ApiOperation({ summary: 'Update extended lesson detail fields for a SkillNode (Admin only)' })
  @ApiResponse({ status: 200, description: 'SkillNode detail updated' })
  @ApiResponse({ status: 400, description: 'Validation error (root fields are locked)' })
  @ApiResponse({ status: 404, description: 'SkillNode not found' })
  async updateNode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSkillNodeDetailDto,
  ): Promise<SkillNodeDetail> {
    return this.skillsService.updateSkillNode(id, dto);
  }

  @Delete('nodes/:id')
  @ApiOperation({ summary: 'Blocked: SkillNodes are managed in Google Drive (Admin only)' })
  @ApiResponse({ status: 403, description: 'Forbidden (Managed in Google Drive)' })
  async deleteNode(): Promise<{ deleted: boolean; id: string }> {
    return this.skillsService.deleteSkillNode();
  }
}
