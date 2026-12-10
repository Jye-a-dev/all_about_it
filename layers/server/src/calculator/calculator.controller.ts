import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator.js';
import type { ValidatedCombination } from '../cms/cms.types.js';
import { CalculatorService } from './calculator.service.js';
import type {
  ActiveRegistryResponse,
  EstimateArchitectureResult,
} from './calculator.types.js';
import { EstimateArchitectureDto, QueryCombinationsDto } from './dto/calculator.dto.js';

@ApiTags('Calculator')
@Controller('v1')
export class CalculatorController {
  constructor(private readonly calculatorService: CalculatorService) {}

  @Public()
  @Get('registry')
  @ApiOperation({
    summary: 'Get active synced registry snapshot (Redis cache-aside <150ms, Public)',
  })
  @ApiResponse({ status: 200, description: 'Active registry snapshot or empty defaults' })
  async getRegistry(): Promise<ActiveRegistryResponse> {
    return this.calculatorService.getActiveRegistry();
  }

  @Public()
  @Get('calculator/combinations')
  @ApiOperation({
    summary: 'List architecture combinations from active registry with optional filters (Public)',
  })
  @ApiResponse({ status: 200, description: 'Filtered list of architecture combinations' })
  async getCombinations(
    @Query() query: QueryCombinationsDto,
  ): Promise<ValidatedCombination[]> {
    return this.calculatorService.getCombinations(query);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('calculator/estimate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Estimate architecture compatibility, anti-over-engineering warnings, infrastructure cost, and CLI init command (Public)',
  })
  @ApiResponse({ status: 200, description: 'Architecture estimation report' })
  @ApiResponse({
    status: 400,
    description: 'Validation failed or invalid/inactive TechStack slugs provided',
  })
  async estimate(
    @Body() dto: EstimateArchitectureDto,
  ): Promise<EstimateArchitectureResult> {
    return this.calculatorService.estimate(dto);
  }
}
