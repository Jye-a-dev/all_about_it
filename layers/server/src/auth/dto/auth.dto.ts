import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiPropertyOptional({
    description: 'GitHub OAuth or personal access token for direct GitHub verification',
    example: 'gho_exampleToken',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  oauth_token?: string;

  @ApiPropertyOptional({
    description: 'Development-only username (disabled when NODE_ENV=production)',
    example: 'dev_member',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  dev_username?: string;

  @ApiPropertyOptional({
    description: 'Local development admin email (active only when NODE_ENV=development)',
    example: 'admin@allaboutit.local',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Local development admin password (active only when NODE_ENV=development)',
    example: 'your_local_dev_password',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  password?: string;
}

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Valid JWT refresh token for rotation',
  })
  @IsString()
  @MinLength(1)
  refreshToken!: string;
}

export class LogoutDto {
  @ApiPropertyOptional({
    description: 'Optional refresh token to revoke alongside the current access token',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  refreshToken?: string;
}

export class DevicePollDto {
  @ApiProperty({
    description: 'GitHub device_code returned from POST /api/v1/auth/github/device',
  })
  @IsString()
  @MinLength(1)
  device_code!: string;
}

export class GitHubCallbackQueryDto {
  @ApiProperty({ description: 'GitHub OAuth authorization code' })
  @IsString()
  @MinLength(1)
  code!: string;

  @ApiProperty({ description: 'One-time CSRF state token stored in Redis' })
  @IsString()
  @MinLength(1)
  state!: string;
}

export class SanitizedUserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '12345678' })
  githubId!: string;

  @ApiProperty({ example: 'octocat' })
  username!: string;

  @ApiPropertyOptional({ nullable: true, example: 'octocat@github.com' })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'https://avatars.githubusercontent.com/u/1' })
  avatarUrl!: string | null;

  @ApiProperty({ enum: Role, example: Role.MEMBER })
  role!: Role;

  @ApiProperty()
  createdAt!: Date;
}

export class AuthTokensResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ example: '7d' })
  expiresIn!: string;

  @ApiProperty({ type: SanitizedUserDto })
  user!: SanitizedUserDto;
}

export class DeviceCodeResponseDto {
  @ApiProperty()
  device_code!: string;

  @ApiProperty({ example: 'WDJB-MJHT' })
  user_code!: string;

  @ApiProperty({ example: 'https://github.com/login/device' })
  verification_uri!: string;

  @ApiProperty({ example: 900 })
  expires_in!: number;

  @ApiProperty({ example: 5 })
  interval!: number;
}

export class LogoutResponseDto {
  @ApiProperty({ example: true })
  loggedOut!: boolean;
}

export class AdminPingResponseDto {
  @ApiProperty({ example: true })
  ok!: boolean;

  @ApiProperty({ enum: Role, example: Role.ADMIN })
  role!: Role;
}
