import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ExportGithubDto } from './dto/export.dto.js';
import type { GithubExportResult } from './export.types.js';
import { ExportBlueprintService } from './export-blueprint.service.js';

interface GithubCreateRepoResponse {
  name: string;
  full_name: string;
  html_url: string;
  private: boolean;
  default_branch?: string;
  owner?: {
    login?: string;
  };
}

@Injectable()
export class GithubExportService {
  private readonly logger = new Logger(GithubExportService.name);

  constructor(
    private readonly authService: AuthService,
    private readonly blueprintService: ExportBlueprintService,
  ) {}

  async exportToGithub(
    user: AuthenticatedUser,
    dto: ExportGithubDto,
  ): Promise<GithubExportResult> {
    const blueprint = await this.blueprintService.generateBlueprint(dto.presetId, user);
    const { username, accessToken } = await this.authService.getDecryptedGithubAccessToken(user.id);

    if (!accessToken) {
      throw new BadRequestException({
        message: 'GitHub account is not linked. Please link your GitHub account via OAuth.',
        error: 'GITHUB_ACCOUNT_NOT_LINKED',
      });
    }

    const isPrivate = dto.isPrivate ?? true;
    const description =
      dto.description?.trim() ||
      `AllAboutIT ${blueprint.scale} architecture blueprint for ${blueprint.title}`;

    const createdRepo = await this.createRepository(accessToken, {
      name: dto.repoName.trim(),
      description,
      isPrivate,
    });

    const ownerLogin = createdRepo.owner?.login || createdRepo.full_name.split('/')[0] || username;
    const branch = createdRepo.default_branch || 'main';
    const filesExported: string[] = [];

    for (const file of blueprint.files) {
      await this.commitFile(accessToken, {
        owner: ownerLogin,
        repo: createdRepo.name,
        path: file.path,
        content: file.content,
        branch,
        message: `chore(blueprint): add ${file.path} via AllAboutIT`,
      });
      filesExported.push(file.path);
    }

    this.logger.log(
      `Exported preset ${blueprint.presetId} to GitHub repository ${createdRepo.full_name} for user ${user.id}`,
    );

    return {
      provider: 'github',
      repoName: createdRepo.name,
      fullName: createdRepo.full_name,
      htmlUrl: createdRepo.html_url,
      isPrivate: createdRepo.private,
      filesExported,
      exportedAt: new Date().toISOString(),
    };
  }

  private async createRepository(
    accessToken: string,
    input: { name: string; description: string; isPrivate: boolean },
  ): Promise<GithubCreateRepoResponse> {
    let response: Response;
    try {
      response = await fetch('https://api.github.com/user/repos', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'AllAboutIT-Server',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: input.name,
          description: input.description,
          private: input.isPrivate,
          auto_init: false,
        }),
      });
    } catch {
      throw new BadGatewayException({
        message: 'Unable to reach GitHub API to create repository.',
        error: 'GITHUB_API_UNREACHABLE',
      });
    }

    if (response.status === 422) {
      throw new ConflictException({
        message: `GitHub repository "${input.name}" already exists or is invalid.`,
        error: 'GITHUB_REPO_EXISTS',
      });
    }

    if (response.status === 401 || response.status === 403) {
      throw new ForbiddenException({
        message:
          'GitHub OAuth token is expired or lacks required repo/public_repo scope. Please re-authenticate with GitHub.',
        error: 'GITHUB_INSUFFICIENT_SCOPE',
      });
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: `GitHub repository creation failed with status ${response.status}.`,
        error: 'GITHUB_API_ERROR',
      });
    }

    return (await response.json()) as GithubCreateRepoResponse;
  }

  private async commitFile(
    accessToken: string,
    input: {
      owner: string;
      repo: string;
      path: string;
      content: string;
      branch: string;
      message: string;
    },
  ): Promise<void> {
    const encodedPath = input.path
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    const url = `https://api.github.com/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/contents/${encodedPath}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'AllAboutIT-Server',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: input.message,
          content: Buffer.from(input.content, 'utf8').toString('base64'),
          branch: input.branch,
        }),
      });
    } catch {
      throw new BadGatewayException({
        message: `Unable to commit "${input.path}" to GitHub repository.`,
        error: 'GITHUB_API_UNREACHABLE',
      });
    }

    if (response.status === 401 || response.status === 403) {
      throw new ForbiddenException({
        message: 'GitHub OAuth token lacks permission to commit files to this repository.',
        error: 'GITHUB_INSUFFICIENT_SCOPE',
      });
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: `Failed to commit "${input.path}" to GitHub (status ${response.status}).`,
        error: 'GITHUB_COMMIT_FAILED',
      });
    }
  }
}
