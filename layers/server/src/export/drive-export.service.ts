import { randomBytes, randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { EnvConfig } from '../config/env.validation.js';
import { RedisService } from '../redis/redis.service.js';
import type { ExportDriveDto } from './dto/export.dto.js';
import type { DriveAuthUrlResult, DriveExportResult } from './export.types.js';
import { ExportBlueprintService } from './export-blueprint.service.js';

export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const EXPORT_DRIVE_STATE_PREFIX = 'export:drive:oauth:state:';
export const EXPORT_DRIVE_STATE_TTL_SECONDS = 300;

interface DriveFileResponse {
  id: string;
  name?: string;
}

@Injectable()
export class DriveExportService {
  private readonly logger = new Logger(DriveExportService.name);

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly redisService: RedisService,
    private readonly blueprintService: ExportBlueprintService,
  ) {}

  async createDriveAuthUrl(user: AuthenticatedUser): Promise<DriveAuthUrlResult> {
    const clientId = (this.configService.get('GOOGLE_CLIENT_ID', { infer: true }) ?? '').trim();
    if (!clientId) {
      throw new InternalServerErrorException('GOOGLE_CLIENT_ID is not configured');
    }

    const state = randomBytes(24).toString('hex');
    await this.redisService.setJson(
      `${EXPORT_DRIVE_STATE_PREFIX}${state}`,
      {
        userId: user.id,
        scope: GOOGLE_DRIVE_FILE_SCOPE,
        createdAt: Date.now(),
      },
      EXPORT_DRIVE_STATE_TTL_SECONDS,
    );

    const redirectUri = this.resolveRedirectUri();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'token',
      scope: GOOGLE_DRIVE_FILE_SCOPE,
      state,
      include_granted_scopes: 'true',
      prompt: 'consent select_account',
    });

    return {
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      scope: GOOGLE_DRIVE_FILE_SCOPE,
      expiresInSeconds: EXPORT_DRIVE_STATE_TTL_SECONDS,
    };
  }

  async exportToDrive(
    user: AuthenticatedUser,
    dto: ExportDriveDto,
  ): Promise<DriveExportResult> {
    const blueprint = await this.blueprintService.generateBlueprint(dto.presetId, user);
    const accessToken = dto.googleDriveAccessToken?.trim() ?? '';

    if (!accessToken) {
      const { authUrl } = await this.createDriveAuthUrl(user);
      throw new BadRequestException({
        message: 'Google Drive authorization with drive.file scope is required.',
        error: 'GOOGLE_DRIVE_AUTH_REQUIRED',
        authUrl,
      });
    }

    const folderName = dto.folderName?.trim() || `AllAboutIT - ${blueprint.title}`;
    const folder = await this.createFolder(user, accessToken, folderName);

    const filesExported: string[] = [];
    for (const file of blueprint.files) {
      await this.uploadFileToFolder(user, accessToken, {
        folderId: folder.id,
        name: file.driveName,
        content: file.content,
        contentType: file.contentType,
      });
      filesExported.push(file.driveName);
    }

    this.logger.log(
      `Exported preset ${blueprint.presetId} to Google Drive folder ${folder.id} for user ${user.id}`,
    );

    return {
      provider: 'google_drive',
      folderId: folder.id,
      folderName,
      folderUrl: `https://drive.google.com/drive/folders/${folder.id}`,
      filesExported,
      exportedAt: new Date().toISOString(),
    };
  }

  private resolveRedirectUri(): string {
    const configured = (this.configService.get('GOOGLE_CALLBACK_URL', { infer: true }) ?? '').trim();
    if (configured) {
      return configured;
    }
    const clientPortalUrl = (this.configService.get('CLIENT_PORTAL_URL', { infer: true }) ?? '')
      .trim()
      .replace(/\/+$/, '');
    if (!clientPortalUrl) {
      throw new InternalServerErrorException('CLIENT_PORTAL_URL is not configured');
    }
    return `${clientPortalUrl}/presets`;
  }

  private async createFolder(
    user: AuthenticatedUser,
    accessToken: string,
    folderName: string,
  ): Promise<DriveFileResponse> {
    let response: Response;
    try {
      response = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: folderName,
          mimeType: 'application/vnd.google-apps.folder',
        }),
      });
    } catch {
      throw new BadGatewayException({
        message: 'Unable to reach Google Drive API to create project folder.',
        error: 'GOOGLE_DRIVE_UNREACHABLE',
      });
    }

    if (response.status === 401 || response.status === 403) {
      const { authUrl } = await this.createDriveAuthUrl(user);
      throw new UnauthorizedException({
        message: 'Google Drive access token is expired or lacks drive.file scope.',
        error: 'GOOGLE_DRIVE_AUTH_REQUIRED',
        authUrl,
      });
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: `Google Drive folder creation failed with status ${response.status}.`,
        error: 'GOOGLE_DRIVE_API_ERROR',
      });
    }

    return (await response.json()) as DriveFileResponse;
  }

  private async uploadFileToFolder(
    user: AuthenticatedUser,
    accessToken: string,
    input: {
      folderId: string;
      name: string;
      content: string;
      contentType: string;
    },
  ): Promise<DriveFileResponse> {
    const boundary = `allaboutit_${randomUUID().replace(/-/g, '')}`;
    const metadata = JSON.stringify({
      name: input.name,
      parents: [input.folderId],
    });

    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      `Content-Type: ${input.contentType}; charset=UTF-8`,
      '',
      input.content,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    let response: Response;
    try {
      response = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        },
      );
    } catch {
      throw new BadGatewayException({
        message: `Unable to upload "${input.name}" to Google Drive.`,
        error: 'GOOGLE_DRIVE_UNREACHABLE',
      });
    }

    if (response.status === 401 || response.status === 403) {
      const { authUrl } = await this.createDriveAuthUrl(user);
      throw new UnauthorizedException({
        message: 'Google Drive access token is expired or lacks drive.file scope.',
        error: 'GOOGLE_DRIVE_AUTH_REQUIRED',
        authUrl,
      });
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: `Failed to upload "${input.name}" to Google Drive (status ${response.status}).`,
        error: 'GOOGLE_DRIVE_UPLOAD_FAILED',
      });
    }

    return (await response.json()) as DriveFileResponse;
  }
}
