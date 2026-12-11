import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { TemplateStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { GITHUB_REPO_URL_REGEX, VALID_STACK_LAYERS } from '../stacks.constants.js';

function normalizeLowercase({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class QueryTechStacksDto {
  @ApiPropertyOptional({
    description: 'Filter by architecture layer (normalized to lowercase)',
    enum: VALID_STACK_LAYERS,
    example: 'server',
  })
  @IsOptional()
  @Transform(normalizeLowercase)
  @IsString()
  @IsIn(VALID_STACK_LAYERS)
  layer?: string;

  @ApiPropertyOptional({
    description: 'Case-insensitive search across name, slug, and language',
    example: 'nest',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by color category tag',
    example: 'red',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  byColor?: string;

  @ApiPropertyOptional({
    description: 'Filter by project scale tag',
    example: 'ĐATN',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  scale?: string;

  @ApiPropertyOptional({
    description: 'Filter by template status (defaults to APPROVED & isActive=true when omitted)',
    enum: TemplateStatus,
  })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiPropertyOptional({
    description: 'Page number (1-based)',
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page (max 100)',
    default: 50,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}

export class CreateTechStackDto {
  @ApiPropertyOptional({
    description: 'Unique kebab-case slug (auto-generated from layer + name if omitted)',
    example: 'server-nestjs',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  slug?: string;

  @ApiProperty({
    description: 'Architecture layer',
    enum: VALID_STACK_LAYERS,
    example: 'server',
  })
  @Transform(normalizeLowercase)
  @IsString()
  @IsIn(VALID_STACK_LAYERS)
  layer!: string;

  @ApiProperty({
    description: 'Display name of the tech stack',
    example: 'NestJS',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    description: 'Primary programming language',
    example: 'TypeScript',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  language?: string;

  @ApiPropertyOptional({
    description: 'GitHub repository URL',
    example: 'https://github.com/nestjs/nest',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(GITHUB_REPO_URL_REGEX, {
    message: 'repoUrl must match https://github.com/<owner>/<repo>',
  })
  repoUrl?: string;

  @ApiPropertyOptional({
    description:
      'Default service port (must not be 5432/6379 and must match layer port convention when locked)',
    example: 3000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  defaultPort?: number | null;

  @ApiPropertyOptional({ description: 'Color tag', example: 'red' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  byColor?: string;

  @ApiPropertyOptional({ description: 'Architecture pattern type', example: 'Modular Monolith' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  archType?: string;

  @ApiPropertyOptional({
    description: 'Applicable project scale tags',
    type: [String],
    example: ['ĐAMH', 'ĐATN', 'Start Up'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scaleTags?: string[];

  @ApiPropertyOptional({
    description: 'Curated quality rating score (0..10)',
    minimum: 0,
    maximum: 10,
    example: 9.2,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  ratingScore?: number;

  @ApiPropertyOptional({
    description: 'Template approval status',
    enum: TemplateStatus,
    default: TemplateStatus.APPROVED,
  })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiPropertyOptional({
    description: 'Whether the tech stack is active',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Architecture overview and role (Tổng quan & Vai trò kiến trúc)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  architectureOverview?: string | null;

  @ApiPropertyOptional({
    description: 'Guidance on when to use this framework (Khi nào nên dùng)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  whenToUse?: string | null;

  @ApiPropertyOptional({
    description: 'Guidance on when to avoid this framework (Khi nào nên tránh)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  whenToAvoid?: string | null;

  @ApiPropertyOptional({
    description: 'Additional technical notes or implementation details (Lưu ý kỹ thuật bổ sung)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  detailNotes?: string | null;
}

export class UpdateTechStackDto extends PartialType(CreateTechStackDto) {}

export class UpdateStackDetailDto {
  @ApiPropertyOptional({
    description: 'Architecture overview and role (Tổng quan & Vai trò kiến trúc)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  architectureOverview?: string | null;

  @ApiPropertyOptional({
    description: 'Guidance on when to use this framework (Khi nào nên dùng)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  whenToUse?: string | null;

  @ApiPropertyOptional({
    description: 'Guidance on when to avoid this framework (Khi nào nên tránh)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  whenToAvoid?: string | null;

  @ApiPropertyOptional({
    description: 'Additional technical notes or implementation details (Lưu ý kỹ thuật bổ sung)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  detailNotes?: string | null;
}
