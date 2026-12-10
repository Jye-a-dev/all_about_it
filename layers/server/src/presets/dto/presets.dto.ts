import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { NoEnvOrCommandInjection } from '../../common/security/env-injection.validator.js';
import { VALID_PRESET_SCALES } from '../presets.constants.js';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class QueryPresetsDto {
  @ApiPropertyOptional({
    description: 'Case-insensitive search across title, field, and domain',
    example: 'ecommerce',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by project scale',
    enum: VALID_PRESET_SCALES,
    example: 'ĐATN',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsIn(VALID_PRESET_SCALES)
  scale?: string;
}

export class CreatePresetDto {
  @ApiProperty({
    description: 'Preset title (2..120 characters)',
    minLength: 2,
    maxLength: 120,
    example: 'SaaS E-Commerce Modular Stack',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  @NoEnvOrCommandInjection('text')
  title!: string;

  @ApiPropertyOptional({
    description: 'Engineering field (e.g., Web, AI, Mobile)',
    example: 'Full-Stack Web',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  @NoEnvOrCommandInjection('text')
  field?: string;

  @ApiPropertyOptional({
    description: 'Business domain (e.g., FinTech, EdTech, E-Commerce)',
    example: 'E-Commerce',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  @NoEnvOrCommandInjection('text')
  domain?: string;

  @ApiProperty({
    description: 'Project scale',
    enum: VALID_PRESET_SCALES,
    example: 'ĐATN',
  })
  @Transform(trimString)
  @IsString()
  @IsIn(VALID_PRESET_SCALES)
  scale!: string;

  @ApiProperty({
    description: 'Map of layer -> stackSlug or stackSlug[]',
    example: { client: 'client-nextjs', server: 'server-nestjs' },
  })
  @IsObject()
  @NoEnvOrCommandInjection('layers')
  selectedLayersJson!: Record<string, string | string[]>;

  @ApiPropertyOptional({
    description:
      'Optional .env.example content; auto-generated from env-contract.json if omitted',
  })
  @IsOptional()
  @IsString()
  @MaxLength(65_536)
  @NoEnvOrCommandInjection('env')
  generatedEnv?: string;
}

export class UpdatePresetDto extends PartialType(CreatePresetDto) {}
