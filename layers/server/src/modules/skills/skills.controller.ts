import { Body, Controller, Get, Put, Query } from '@nestjs/common';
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
import { QuerySkillTreeDto, UpdateSkillProgressDto } from './dto/skills.dto.js';
import { SkillsService } from './skills.service.js';
import type { SkillTreeResponse, UpdateSkillProgressResponse } from './skills.types.js';

@ApiTags('Skills')
@ApiBearerAuth('access-token')
@Roles(Role.MEMBER, Role.CONTRIBUTOR, Role.ADMIN)
@Controller('v1/skills')
export class SkillsController {
  constructor(private readonly skillsService: SkillsService) {}

  @Get('tree')
  @ApiOperation({
    summary: 'Get hierarchical skill tree merged with the authenticated user progress',
  })
  @ApiResponse({
    status: 200,
    description: 'Hierarchical skill tree grouped by track with user completion status and summary',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getTree(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QuerySkillTreeDto,
  ): Promise<SkillTreeResponse> {
    return this.skillsService.getSkillTree(user.id, query);
  }

  @Put('progress')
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
