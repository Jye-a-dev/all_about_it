import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { Role, TemplateStatus } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { TokenCryptoService } from '../common/crypto/token-crypto.service.js';
import { EnvInjectionBlockedException } from '../common/security/env-injection.validator.js';
import type { EnvConfig } from '../config/env.validation.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RedisService } from '../redis/redis.service.js';
import {
  DriveExportService,
  EXPORT_DRIVE_STATE_PREFIX,
  EXPORT_DRIVE_STATE_TTL_SECONDS,
  GOOGLE_DRIVE_FILE_SCOPE,
} from './drive-export.service.js';
import { ExportBlueprintService } from './export-blueprint.service.js';
import { GithubExportService } from './github-export.service.js';

const USER_A: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  githubId: '1001',
  username: 'alice',
  email: 'alice@example.com',
  role: Role.MEMBER,
  jti: 'jti-user-a',
  exp: 9_999_999_999,
};

const USER_B: AuthenticatedUser = {
  id: '22222222-2222-4222-8222-222222222222',
  githubId: '1002',
  username: 'bob',
  email: 'bob@example.com',
  role: Role.MEMBER,
  jti: 'jti-user-b',
  exp: 9_999_999_999,
};

const SAMPLE_PRESET = {
  id: '33333333-3333-4333-8333-333333333333',
  ownerId: USER_A.id,
  title: 'SaaS EdTech Modular Stack',
  field: 'Web',
  domain: 'EdTech',
  scale: 'ĐATN',
  selectedLayersJson: {
    client: 'client-nextjs',
    server: 'server-nestjs',
    ai: 'ai-fastapi',
  },
  generatedEnv: [
    'CL_USER_PORT=5000',
    'SERVER_PORT=3000',
    'AI_PORT=3100',
    'POSTGRES_PORT=5432',
    'REDIS_PORT=6379',
  ].join('\n'),
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-10T00:00:00.000Z'),
};

const SAMPLE_STACKS = [
  {
    id: 'stack-1',
    slug: 'client-nextjs',
    layer: 'client',
    name: 'Next.js',
    language: 'TypeScript',
    repoUrl: 'https://github.com/vercel/next.js',
    defaultPort: 5000,
    byColor: 'blue',
    archType: 'SSR',
    scaleTags: ['ĐATN'],
    ratingScore: 4.9,
    stars: 120000,
    lastCommitAt: null,
    isStale: false,
    status: TemplateStatus.APPROVED,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'stack-2',
    slug: 'server-nestjs',
    layer: 'server',
    name: 'NestJS',
    language: 'TypeScript',
    repoUrl: 'https://github.com/nestjs/nest',
    defaultPort: 3000,
    byColor: 'red',
    archType: 'Modular Monolith',
    scaleTags: ['ĐATN'],
    ratingScore: 4.8,
    stars: 65000,
    lastCommitAt: null,
    isStale: false,
    status: TemplateStatus.APPROVED,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

function createConfigServiceMock(overrides: Record<string, string> = {}): ConfigService<EnvConfig, true> {
  const values: Record<string, string> = {
    TOKEN_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    GOOGLE_CLIENT_ID: 'google-client-id-123.apps.googleusercontent.com',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
    CLIENT_PORTAL_URL: 'http://localhost:5000',
    ...overrides,
  };
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('ExportModule (task[001]-021)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('ExportBlueprintService', () => {
    it('generates 5 blueprint files adhering to AllAboutIT locked Port Matrix', async () => {
      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
      } as unknown as PrismaService;

      const service = new ExportBlueprintService(prismaMock);
      const result = await service.generateBlueprint(SAMPLE_PRESET.id, USER_A);

      expect(result.presetId).toBe(SAMPLE_PRESET.id);
      expect(result.files.map((f) => f.path)).toEqual([
        'README.md',
        'AGENTS.md',
        'docker-compose.yml',
        'gateway/Caddyfile',
        '.env.example',
      ]);

      const compose = result.files.find((f) => f.path === 'docker-compose.yml')?.content ?? '';
      expect(compose).toContain('internal: true');
      expect(compose).toContain('"80:80"');
      expect(compose).toContain('"443:443"');
      expect(compose).toContain('expose:\n      - "5432"');
      expect(compose).toContain('expose:\n      - "6379"');

      const caddy = result.files.find((f) => f.path === 'gateway/Caddyfile')?.content ?? '';
      expect(caddy).toContain('flush_interval -1');
      expect(caddy).toContain('handle /ai/*');
      expect(caddy).toContain('reverse_proxy client:5000');

      const readme = result.files.find((f) => f.path === 'README.md')?.content ?? '';
      expect(readme).toContain(`npx allaboutit init --preset ${SAMPLE_PRESET.id}`);
    });

    it('blocks IDOR when another user attempts to export a preset (403 Forbidden)', async () => {
      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
      } as unknown as PrismaService;

      const service = new ExportBlueprintService(prismaMock);

      await expect(service.generateBlueprint(SAMPLE_PRESET.id, USER_B)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('blocks dangerous generatedEnv payloads (NODE_OPTIONS / LD_PRELOAD / command injection)', async () => {
      const dangerousPayloads = [
        'NODE_OPTIONS=--require=/tmp/evil.js',
        'LD_PRELOAD=/tmp/evil.so',
        'APP_SECRET=$(whoami)',
      ];

      for (const generatedEnv of dangerousPayloads) {
        const prismaMock = {
          preset: {
            findUnique: vi.fn().mockResolvedValue({
              ...SAMPLE_PRESET,
              generatedEnv,
            }),
          },
        } as unknown as PrismaService;

        const service = new ExportBlueprintService(prismaMock);
        await expect(service.generateBlueprint(SAMPLE_PRESET.id, USER_A)).rejects.toThrow(
          EnvInjectionBlockedException,
        );
      }
    });
  });

  describe('GithubExportService', () => {
    it('decrypts GitHub token via AuthService, creates repo, and commits all 5 blueprint files', async () => {
      const configService = createConfigServiceMock();
      const tokenCrypto = new TokenCryptoService(configService);
      const encryptedToken = tokenCrypto.encrypt('gho_test_secret_token_value');

      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: USER_A.id,
            username: USER_A.username,
            githubAccessTokenEncrypted: encryptedToken,
          }),
        },
      } as unknown as PrismaService;

      const authService = new AuthService(
        prismaMock,
        {} as RedisService,
        {} as JwtService,
        configService,
        tokenCrypto,
      );

      const fetchMock = vi.fn((url: string | URL | Request) => {
        if (url === 'https://api.github.com/user/repos') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                name: 'saas-edtech-stack',
                full_name: 'alice/saas-edtech-stack',
                html_url: 'https://github.com/alice/saas-edtech-stack',
                private: true,
                default_branch: 'main',
                owner: { login: 'alice' },
              }),
              { status: 201 },
            ),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ content: { path: 'ok' } }), { status: 201 }),
        );
      });
      globalThis.fetch = fetchMock;

      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new GithubExportService(authService, blueprintService);

      const result = await service.exportToGithub(USER_A, {
        presetId: SAMPLE_PRESET.id,
        repoName: 'saas-edtech-stack',
        isPrivate: true,
      });

      expect(result.provider).toBe('github');
      expect(result.fullName).toBe('alice/saas-edtech-stack');
      expect(result.htmlUrl).toBe('https://github.com/alice/saas-edtech-stack');
      expect(result.filesExported).toHaveLength(5);
      expect(fetchMock).toHaveBeenCalledTimes(6);
      expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/user/repos');
    });

    it('throws 400 GITHUB_ACCOUNT_NOT_LINKED when user has no encrypted GitHub token', async () => {
      const configService = createConfigServiceMock();
      const tokenCrypto = new TokenCryptoService(configService);

      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: USER_A.id,
            username: USER_A.username,
            githubAccessTokenEncrypted: null,
          }),
        },
      } as unknown as PrismaService;

      const authService = new AuthService(
        prismaMock,
        {} as RedisService,
        {} as JwtService,
        configService,
        tokenCrypto,
      );
      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new GithubExportService(authService, blueprintService);

      try {
        await service.exportToGithub(USER_A, {
          presetId: SAMPLE_PRESET.id,
          repoName: 'my-repo',
        });
        expect.fail('Expected BadRequestException');
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        const body = (err as BadRequestException).getResponse() as Record<string, unknown>;
        expect(body.error).toBe('GITHUB_ACCOUNT_NOT_LINKED');
      }
    });

    it('throws 409 GITHUB_REPO_EXISTS when GitHub API returns 422', async () => {
      const configService = createConfigServiceMock();
      const tokenCrypto = new TokenCryptoService(configService);
      const encryptedToken = tokenCrypto.encrypt('gho_test_secret_token_value');

      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: USER_A.id,
            username: USER_A.username,
            githubAccessTokenEncrypted: encryptedToken,
          }),
        },
      } as unknown as PrismaService;

      const authService = new AuthService(
        prismaMock,
        {} as RedisService,
        {} as JwtService,
        configService,
        tokenCrypto,
      );

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Repository creation failed.' }), { status: 422 }),
      );

      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new GithubExportService(authService, blueprintService);

      await expect(
        service.exportToGithub(USER_A, {
          presetId: SAMPLE_PRESET.id,
          repoName: 'existing-repo',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('DriveExportService', () => {
    it('generates OAuth2 URL strictly scoped to drive.file and stores CSRF state in Redis', async () => {
      const configService = createConfigServiceMock();
      const setJsonMock = vi.fn().mockResolvedValue(undefined);
      const redisMock = {
        setJson: setJsonMock,
      } as unknown as RedisService;
      const prismaMock = {} as PrismaService;
      const blueprintService = new ExportBlueprintService(prismaMock);

      const service = new DriveExportService(configService, redisMock, blueprintService);
      const result = await service.createDriveAuthUrl(USER_A);

      expect(result.scope).toBe(GOOGLE_DRIVE_FILE_SCOPE);
      expect(result.expiresInSeconds).toBe(EXPORT_DRIVE_STATE_TTL_SECONDS);

      const parsedUrl = new URL(result.authUrl);
      expect(parsedUrl.origin).toBe('https://accounts.google.com');
      expect(parsedUrl.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file');
      expect(setJsonMock).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`^${EXPORT_DRIVE_STATE_PREFIX}`)),
        expect.objectContaining({ userId: USER_A.id, scope: GOOGLE_DRIVE_FILE_SCOPE }),
        EXPORT_DRIVE_STATE_TTL_SECONDS,
      );
    });

    it('returns 400 GOOGLE_DRIVE_AUTH_REQUIRED with authUrl when token is missing', async () => {
      const configService = createConfigServiceMock();
      const redisMock = {
        setJson: vi.fn().mockResolvedValue(undefined),
      } as unknown as RedisService;
      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
      } as unknown as PrismaService;

      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new DriveExportService(configService, redisMock, blueprintService);

      try {
        await service.exportToDrive(USER_A, { presetId: SAMPLE_PRESET.id });
        expect.fail('Expected BadRequestException');
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        const body = (err as BadRequestException).getResponse() as Record<string, unknown>;
        expect(body.error).toBe('GOOGLE_DRIVE_AUTH_REQUIRED');
        expect(typeof body.authUrl).toBe('string');
        expect(String(body.authUrl)).toContain('drive.file');
      }
    });

    it('creates Google Drive folder and uploads all 5 blueprint files when token is valid', async () => {
      const configService = createConfigServiceMock();
      const redisMock = {
        setJson: vi.fn().mockResolvedValue(undefined),
      } as unknown as RedisService;
      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
      } as unknown as PrismaService;

      const fetchMock = vi.fn((url: string | URL | Request) => {
        if (url === 'https://www.googleapis.com/drive/v3/files') {
          return Promise.resolve(new Response(JSON.stringify({ id: 'folder-abc-123' }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ id: 'file-xyz' }), { status: 200 }));
      });
      globalThis.fetch = fetchMock;

      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new DriveExportService(configService, redisMock, blueprintService);

      const result = await service.exportToDrive(USER_A, {
        presetId: SAMPLE_PRESET.id,
        googleDriveAccessToken: 'ya29.valid_user_drive_file_token',
      });

      expect(result.provider).toBe('google_drive');
      expect(result.folderId).toBe('folder-abc-123');
      expect(result.folderUrl).toBe('https://drive.google.com/drive/folders/folder-abc-123');
      expect(result.filesExported).toEqual([
        'README.md',
        'AGENTS.md',
        'docker-compose.yml',
        'Caddyfile',
        '.env.example',
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(6);
      expect(fetchMock.mock.calls[0]?.[0]).toBe('https://www.googleapis.com/drive/v3/files');
    });

    it('throws 401 GOOGLE_DRIVE_AUTH_REQUIRED when Google Drive API rejects expired token', async () => {
      const configService = createConfigServiceMock();
      const redisMock = {
        setJson: vi.fn().mockResolvedValue(undefined),
      } as unknown as RedisService;
      const prismaMock = {
        preset: {
          findUnique: vi.fn().mockResolvedValue(SAMPLE_PRESET),
        },
        techStack: {
          findMany: vi.fn().mockResolvedValue(SAMPLE_STACKS),
        },
      } as unknown as PrismaService;

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 401 } }), { status: 401 }));

      const blueprintService = new ExportBlueprintService(prismaMock);
      const service = new DriveExportService(configService, redisMock, blueprintService);

      await expect(
        service.exportToDrive(USER_A, {
          presetId: SAMPLE_PRESET.id,
          googleDriveAccessToken: 'expired-token',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
