import { InternalServerErrorException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.validation.js';
import { GoogleWorkspaceConnector } from './google-workspace.connector.js';

function createConfigService(
  values: Partial<Record<keyof EnvConfig, string>>,
): ConfigService<EnvConfig, true> {
  return {
    get: vi.fn((key: keyof EnvConfig) => values[key] ?? ''),
  } as unknown as ConfigService<EnvConfig, true>;
}

function mockFetchJson(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function extractUrl(input: string | URL | Request): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.toString() : input.url;
}

describe('GoogleWorkspaceConnector Root-Folder Discovery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-discovers Framework inside level-1 subfolder (Domination), Knowledge, and Programming_Language from GOOGLE_DRIVE_ROOT_FOLDER_ID', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = extractUrl(input);
      if (url.includes('%27root-folder-1%27+in+parents')) {
        return Promise.resolve(
          mockFetchJson({
            files: [
              {
                id: 'domination-folder-1',
                name: 'Domination',
                mimeType: 'application/vnd.google-apps.folder',
              },
              {
                id: 'knowledge-folder-1',
                name: 'Knowledge',
                mimeType: 'application/vnd.google-apps.folder',
              },
              {
                id: 'proglang-folder-1',
                name: 'Programming_Language',
                mimeType: 'application/vnd.google-apps.folder',
              },
            ],
          }),
        );
      }
      if (url.includes('%27domination-folder-1%27+in+parents')) {
        return Promise.resolve(
          mockFetchJson({
            files: [
              {
                id: 'framework-sheet-in-domination',
                name: 'Framework',
                mimeType: 'application/vnd.google-apps.spreadsheet',
              },
            ],
          }),
        );
      }
      return Promise.resolve(mockFetchJson({ files: [] }));
    });

    const connector = new GoogleWorkspaceConnector(
      createConfigService({ GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-1' }),
    );
    const resolved = await connector.resolveSourceIds('fake-token');

    expect(resolved).toEqual({
      spreadsheetId: 'framework-sheet-in-domination',
      knowledgeFolderId: 'knowledge-folder-1',
      progLangFolderId: 'proglang-folder-1',
    });
  });

  it('throws clear error when GOOGLE_DRIVE_ROOT_FOLDER_ID is missing and overrides are incomplete', async () => {
    const connector = new GoogleWorkspaceConnector(createConfigService({}));
    await expect(connector.resolveSourceIds('fake-token')).rejects.toThrow(
      /GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured/,
    );
  });

  it('throws clear error when 1 of the 3 sources is missing (0 results)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = extractUrl(input);
      if (url.includes('%27root-folder-1%27+in+parents')) {
        return Promise.resolve(
          mockFetchJson({
            files: [
              {
                id: 'knowledge-folder-1',
                name: 'Knowledge',
                mimeType: 'application/vnd.google-apps.folder',
              },
              // Missing Programming_Language and Framework
            ],
          }),
        );
      }
      return Promise.resolve(mockFetchJson({ files: [] }));
    });

    const connector = new GoogleWorkspaceConnector(
      createConfigService({ GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-1' }),
    );
    await expect(connector.resolveSourceIds('fake-token')).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('throws clear error when duplicate (>1) items share the same name under root folder', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = extractUrl(input);
      if (url.includes('%27root-folder-1%27+in+parents')) {
        return Promise.resolve(
          mockFetchJson({
            files: [
              {
                id: 'knowledge-1',
                name: 'Knowledge',
                mimeType: 'application/vnd.google-apps.folder',
              },
              {
                id: 'knowledge-2',
                name: 'Knowledge',
                mimeType: 'application/vnd.google-apps.folder',
              },
              {
                id: 'proglang-1',
                name: 'Programming_Language',
                mimeType: 'application/vnd.google-apps.folder',
              },
              {
                id: 'framework-1',
                name: 'Framework',
                mimeType: 'application/vnd.google-apps.spreadsheet',
              },
            ],
          }),
        );
      }
      return Promise.resolve(mockFetchJson({ files: [] }));
    });

    const connector = new GoogleWorkspaceConnector(
      createConfigService({ GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder-1' }),
    );
    await expect(connector.resolveSourceIds('fake-token')).rejects.toThrow(/duplicate/i);
  });

  it('uses explicit request body overrides without hitting Drive discovery when all 3 are supplied', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const connector = new GoogleWorkspaceConnector(createConfigService({}));

    const resolved = await connector.resolveSourceIds('fake-token', {
      frameworkSheetId: 'override-sheet',
      knowledgeFolderId: 'override-knowledge',
      progLangFolderId: 'override-proglang',
    });

    expect(resolved).toEqual({
      spreadsheetId: 'override-sheet',
      knowledgeFolderId: 'override-knowledge',
      progLangFolderId: 'override-proglang',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
