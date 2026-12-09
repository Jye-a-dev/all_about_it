import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBasicAuth,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service.js';
import type {
  AuthTokensResponse,
  AuthenticatedUser,
  GitHubDeviceCodeResponse,
  SanitizedUser,
} from './auth.types.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { Roles } from './decorators/roles.decorator.js';
import {
  AdminPingResponseDto,
  AuthTokensResponseDto,
  DeviceCodeResponseDto,
  DevicePollDto,
  GitHubCallbackQueryDto,
  LoginDto,
  LogoutDto,
  LogoutResponseDto,
  RefreshTokenDto,
  SanitizedUserDto,
} from './dto/auth.dto.js';

@ApiTags('Auth')
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('github')
  @ApiOperation({ summary: 'Redirect to GitHub OAuth authorization URL (Web Portal)' })
  @ApiResponse({ status: 302, description: 'Redirects to GitHub OAuth consent screen' })
  async githubRedirect(@Res() res: Response): Promise<void> {
    const url = await this.authService.createGitHubAuthorizeUrl();
    res.redirect(302, url);
  }

  @Public()
  @Get('github/callback')
  @ApiOperation({ summary: 'Handle GitHub OAuth callback and issue JWT pair' })
  @ApiResponse({ status: 200, description: 'Authenticated user and JWT pair', type: AuthTokensResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid or expired OAuth state/code' })
  async githubCallback(@Query() query: GitHubCallbackQueryDto): Promise<AuthTokensResponse> {
    return this.authService.handleGitHubCallback(query.code, query.state);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('github/device')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate GitHub Device Flow for CLI (allaboutit login)' })
  @ApiResponse({ status: 200, description: 'Device verification codes returned', type: DeviceCodeResponseDto })
  async githubDeviceStart(): Promise<GitHubDeviceCodeResponse> {
    return this.authService.initiateDeviceFlow();
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('github/device/poll')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Poll GitHub Device Flow and issue JWT pair upon authorization' })
  @ApiResponse({ status: 200, description: 'Authenticated user and JWT pair', type: AuthTokensResponseDto })
  @ApiResponse({ status: 400, description: 'Authorization pending or slow down' })
  @ApiResponse({ status: 401, description: 'Device code expired or access denied' })
  async githubDevicePoll(@Body() dto: DevicePollDto): Promise<AuthTokensResponse> {
    return this.authService.pollDeviceFlow(dto.device_code);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Login via GitHub OAuth token, local dev admin email/password (development only), or dev_username (non-production only)',
  })
  @ApiResponse({ status: 200, description: 'Authenticated user and JWT pair', type: AuthTokensResponseDto })
  @ApiResponse({ status: 400, description: 'Validation failed or missing credentials' })
  @ApiResponse({ status: 401, description: 'Invalid credentials or bypass disabled' })
  @ApiResponse({ status: 403, description: 'dev_username disabled in production' })
  async login(@Body() dto: LoginDto): Promise<AuthTokensResponse> {
    return this.authService.login(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue a new JWT pair' })
  @ApiResponse({ status: 200, description: 'New JWT pair issued', type: AuthTokensResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid, expired, or revoked refresh token' })
  async refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokensResponse> {
    return this.authService.refresh(dto.refreshToken);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiBasicAuth('dev-basic')
  @ApiOperation({ summary: 'Revoke current access token (and optional refresh token) via Redis blacklist' })
  @ApiResponse({ status: 200, description: 'Tokens revoked', type: LogoutResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
  ): Promise<{ loggedOut: boolean }> {
    return this.authService.logout(user, dto.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiBasicAuth('dev-basic')
  @ApiOperation({ summary: 'Get sanitized profile of currently authenticated user' })
  @ApiResponse({ status: 200, description: 'Authenticated user profile', type: SanitizedUserDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<SanitizedUser> {
    return this.authService.getMe(user.id);
  }

  @Get('admin-ping')
  @Roles(Role.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiBasicAuth('dev-basic')
  @ApiOperation({ summary: 'Admin-only RBAC verification endpoint' })
  @ApiResponse({ status: 200, description: 'Admin access verified', type: AdminPingResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden — requires ADMIN role' })
  adminPing(): { ok: boolean; role: Role } {
    return { ok: true, role: Role.ADMIN };
  }
}
