import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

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
