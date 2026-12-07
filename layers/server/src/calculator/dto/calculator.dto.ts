import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  CALCULATOR_SCALES,
  type CalculatorScale,
  TRAFFIC_TIERS,
  type TrafficTier,
} from '../calculator.constants.js';

export class QueryCombinationsDto {
  @ApiPropertyOptional({ description: 'Filter by field (case-insensitive)', example: 'Web' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  field?: string;

  @ApiPropertyOptional({
    description: 'Filter by target scale',
    enum: CALCULATOR_SCALES,
    example: 'ĐATN',
  })
  @IsOptional()
  @IsIn(CALCULATOR_SCALES)
  scale?: CalculatorScale;

  @ApiPropertyOptional({
    description: 'Search across combination name, explain, and formula',
    example: 'NextJS',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class EstimateArchitectureDto {
  @ApiProperty({
    description: 'Target project scale',
    enum: CALCULATOR_SCALES,
    example: 'ĐATN',
  })
  @IsIn(CALCULATOR_SCALES)
  scale!: CalculatorScale;

  @ApiPropertyOptional({ description: 'Application field', example: 'SaaS' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  field?: string;

  @ApiPropertyOptional({ description: 'Business domain', example: 'EdTech' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  domain?: string;

  @ApiPropertyOptional({
    description: 'Selected TechStack slugs',
    type: [String],
    example: ['client-nextjs', 'server-nestjs'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  stackSlugs?: string[];

  @ApiPropertyOptional({
    description: 'Expected traffic tier',
    enum: TRAFFIC_TIERS,
    default: 'low',
    example: 'low',
  })
  @IsOptional()
  @IsIn(TRAFFIC_TIERS)
  trafficTier?: TrafficTier;
}
