import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { NoEnvOrCommandInjection } from '../../common/security/env-injection.validator.js';

export class ExportGithubDto {
  @ApiProperty({ description: 'Preset UUID to export', format: 'uuid' })
  @IsUUID()
  presetId!: string;

  @ApiProperty({
    description: 'Target GitHub repository name',
    example: 'my-allaboutit-stack',
  })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{1,100}$/, {
    message: 'repoName must contain 1-100 characters from [a-zA-Z0-9._-]',
  })
  repoName!: string;

  @ApiPropertyOptional({
    description: 'Optional repository description',
    maxLength: 300,
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @NoEnvOrCommandInjection('text')
  description?: string;

  @ApiPropertyOptional({
    description: 'Whether the created GitHub repository is private (default: true)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
}

export class ExportDriveDto {
  @ApiProperty({ description: 'Preset UUID to export', format: 'uuid' })
  @IsUUID()
  presetId!: string;

  @ApiPropertyOptional({
    description: 'Optional Google Drive folder name',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @NoEnvOrCommandInjection('text')
  folderName?: string;

  @ApiPropertyOptional({
    description: 'User-scoped Google Drive OAuth2 access token (drive.file scope)',
    maxLength: 4096,
  })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  googleDriveAccessToken?: string;
}
