import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class QuerySkillTreeDto {
  @ApiPropertyOptional({
    description: 'Optional filter by pillar or category (case-insensitive)',
    example: 'Knowledge',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  track?: string;
}

export class UpdateSkillProgressDto {
  @ApiProperty({
    description: 'Target SkillNode UUID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  nodeId!: string;

  @ApiProperty({
    description: 'Self-marked completion status (no prerequisite or quiz gate)',
    example: true,
  })
  @IsBoolean()
  completed!: boolean;
}

export class CreateSkillNodeDto {
  @ApiPropertyOptional({
    description: 'Pillar name (Programming_Language or Knowledge)',
    default: 'Programming_Language',
    example: 'Programming_Language',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  pillar?: string;

  @ApiProperty({
    description: 'Programming language or category name',
    example: 'Python',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  language!: string;

  @ApiPropertyOptional({
    description: 'Difficulty level (Starter, Better, Intermediate, Welldone, Master)',
    example: 'Starter',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  level?: string;

  @ApiPropertyOptional({
    description: 'Topic grouping within the level',
    example: 'Biến & Kiểu dữ liệu',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  topic?: string;

  @ApiPropertyOptional({
    description: 'Lesson sequence number (STT)',
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  orderIndex?: number;

  @ApiProperty({
    description: 'Lesson title',
    example: 'Khai báo biến & Ép kiểu dữ liệu (int, float, str, bool)',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    description: 'Lesson objective (Mục tiêu bài học)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @ApiPropertyOptional({
    description: 'Practice note / exercise hint (Gợi ý thực hành)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  practiceNote?: string;

  @ApiPropertyOptional({
    description: 'Optional reference URL (e.g. GitHub)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  referenceUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Optional color tag',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  byColor?: string | null;

  @ApiPropertyOptional({
    description: 'Optional custom slug',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(180)
  slug?: string;
}

export class UpdateSkillNodeDto extends PartialType(CreateSkillNodeDto) {}

export class UpdateSkillNodeDetailDto {
  @ApiPropertyOptional({
    description: 'Lesson objective (Mục tiêu bài học)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  summary?: string | null;

  @ApiPropertyOptional({
    description: 'Practice note / exercise hint (Gợi ý thực hành)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(8000)
  practiceNote?: string | null;

  @ApiPropertyOptional({
    description: 'Detailed lesson Markdown content (Nội dung hướng dẫn / Ví dụ minh họa)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(32000)
  contentMd?: string | null;
}
