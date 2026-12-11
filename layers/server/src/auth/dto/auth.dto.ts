import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

function parseOptionalBoolean({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return value;
}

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

  @ApiPropertyOptional({
    description: 'Persist session across browser restarts (30d vs 24h refresh token)',
    default: true,
  })
  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  rememberMe?: boolean;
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

export class OAuthRedirectQueryDto {
  @ApiPropertyOptional({
    description: 'Relative portal path to redirect after OAuth completion',
    example: '/presets',
  })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  redirect?: string;

  @ApiPropertyOptional({
    description: 'Persist session across browser restarts (30d vs 24h refresh token)',
    default: true,
  })
  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  rememberMe?: boolean;
}

export class OAuthCallbackQueryDto {
  @ApiPropertyOptional({ description: 'OAuth authorization code' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'One-time CSRF state token stored in Redis' })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ description: 'OAuth error code returned by provider' })
  @IsOptional()
  @IsString()
  error?: string;

  @ApiPropertyOptional({ description: 'OAuth error description returned by provider' })
  @IsOptional()
  @IsString()
  error_description?: string;

  @ApiPropertyOptional({ description: 'OAuth error URI returned by provider' })
  @IsOptional()
  @IsString()
  error_uri?: string;

  @ApiPropertyOptional({ description: 'RFC 9207 OAuth authorization server issuer identifier' })
  @IsOptional()
  @IsString()
  iss?: string;

  @ApiPropertyOptional({ description: 'Granted OAuth scopes' })
  @IsOptional()
  @IsString()
  scope?: string;

  @ApiPropertyOptional({ description: 'Google OAuth authenticated user index' })
  @IsOptional()
  @IsString()
  authuser?: string;

  @ApiPropertyOptional({ description: 'OIDC prompt parameter echoed on callback' })
  @IsOptional()
  @IsString()
  prompt?: string;

  @ApiPropertyOptional({ description: 'Google Workspace hosted domain parameter' })
  @IsOptional()
  @IsString()
  hd?: string;

  @ApiPropertyOptional({ description: 'OIDC session_state parameter' })
  @IsOptional()
  @IsString()
  session_state?: string;
}

export class GitHubCallbackQueryDto extends OAuthCallbackQueryDto {}

export class GoogleCallbackQueryDto extends OAuthCallbackQueryDto {}

export class EmailOtpRequestDto {
  @ApiProperty({
    description: 'User email address for 6-character confirmation code',
    example: 'member@example.com',
  })
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class EmailOtpVerifyDto {
  @ApiProperty({
    description: 'User email address',
    example: 'member@example.com',
  })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    description: '6-character uppercase confirmation code',
    example: 'K7M9P2',
  })
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-Za-z0-9]{6}$/, {
    message: 'Confirmation code must be exactly 6 alphanumeric characters',
  })
  code!: string;

  @ApiPropertyOptional({
    description: 'Persist session across browser restarts (30d vs 24h refresh token)',
    default: true,
  })
  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean()
  rememberMe?: boolean;

  @ApiPropertyOptional({
    description: 'Optional display name / username when registering a new account',
    example: 'nguyen_dev',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  displayName?: string;
}

export class EmailOtpRequestResponseDto {
  @ApiProperty({ example: true })
  sent!: boolean;

  @ApiProperty({ example: 300 })
  expiresInSeconds!: number;

  @ApiProperty({ example: 60 })
  cooldownSeconds!: number;

  @ApiProperty({ enum: ['smtp', 'dev_console'], example: 'smtp' })
  delivery!: 'smtp' | 'dev_console';
}

export class SanitizedUserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiPropertyOptional({ nullable: true, example: '12345678' })
  githubId!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '10987654321' })
  googleId?: string | null;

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
