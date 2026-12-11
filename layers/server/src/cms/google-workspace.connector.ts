import { createHash } from 'node:crypto';
import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleAuth } from 'google-auth-library';
import type { EnvConfig } from '../config/env.validation.js';
import {
  CALCULATOR_TAB,
  COMBINATION_TAB,
  GOOGLE_READONLY_SCOPES,
  NOTE_TAB,
  TECH_STACK_TABS,
  TUTORIAL_TAB,
} from './cms.constants.js';
import type {
  CmsSourceOverrides,
  CmsSyncScopeFilter,
  DriveFolderKey,
  DrivePillar,
  ParsedCombinationRow,
  ParsedDriveSkillNode,
  ParsedNoteData,
  ParsedTechStackRow,
  RawCmsExtraction,
  SyncSourceDriveFileInfo,
  SyncSourcesResponse,
  SyncSourceTabInfo,
} from './cms.types.js';
import {
  parseCalculatorSheet,
  parseCombinationSheet,
  parseNoteSheet,
  parseTechStackSheet,
  parseTutorialSheet,
} from './google-sheets.parser.js';
import {
  extractWorkbookTabsFromXlsx,
  parseKnowledgeSpreadsheetToNodes,
  parseProgrammingLanguageWorkbook,
  type WorkbookTabRows,
} from './programming-language.parser.js';

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  project_id?: string;
}

interface SheetsMetadataResponse {
  properties?: {
    title?: string;
  };
  sheets?: Array<{
    properties?: {
      title?: string;
      index?: number;
    };
  }>;
}

interface SheetsValuesResponse {
  values?: string[][];
}

interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  description?: string;
}

interface DriveListResponse {
  files?: DriveFileEntry[];
  nextPageToken?: string;
}

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const GOOGLE_SPREADSHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface DriveFrontmatterMetadata {
  byColor: string | null;
  title: string | null;
  sortOrder: number | null;
}

export function computeDriveContentHash(contentMd: string): string {
  const normalized = contentMd.replace(/\r\n/g, '\n').trim();
  return createHash('sha256').update(normalized).digest('hex');
}

export function parseDriveFrontmatter(
  contentMd: string,
  description?: string,
): DriveFrontmatterMetadata {
  let byColor: string | null = null;
  let title: string | null = null;
  let sortOrder: number | null = null;

  const frontmatterMatch = /^---\s*\r?\n([\s\S]*?)\r?\n---/.exec(contentMd);
  if (frontmatterMatch?.[1]) {
    const block = frontmatterMatch[1];
    const colorLine = /^(?:by_?color|color)\s*:\s*['"]?([^\r\n'"]+)['"]?/im.exec(block);
    if (colorLine?.[1]) {
      byColor = colorLine[1].trim();
    }
    const titleLine = /^title\s*:\s*['"]?([^\r\n'"]+)['"]?/im.exec(block);
    if (titleLine?.[1]) {
      title = titleLine[1].trim();
    }
    const orderLine = /^(?:sort_?order|order)\s*:\s*['"]?(-?\d+)['"]?/im.exec(block);
    if (orderLine?.[1]) {
      const parsed = Number.parseInt(orderLine[1], 10);
      if (Number.isFinite(parsed)) {
        sortOrder = parsed;
      }
    }
  }

  if (!byColor && description) {
    const descMatch = /(?:by_?color|color)\s*[:=]\s*([^\s,;]+)/i.exec(description);
    if (descMatch?.[1]) {
      byColor = descMatch[1].trim();
    }
  }

  return { byColor, title, sortOrder };
}

@Injectable()
export class GoogleWorkspaceConnector {
  private readonly logger = new Logger(GoogleWorkspaceConnector.name);

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  async listAvailableSources(
    overrides: CmsSourceOverrides = {},
  ): Promise<SyncSourcesResponse> {
    const accessToken = await this.getReadonlyAccessToken();
    const { spreadsheetId, knowledgeFolderId, progLangFolderId } = await this.resolveSourceIds(
      accessToken,
      overrides,
    );

    const [spreadsheetMeta, knowledgeFiles, progLangFiles] = await Promise.all([
      this.fetchSpreadsheetMetadata(spreadsheetId, accessToken),
      knowledgeFolderId
        ? this.listDrivePillarFiles(knowledgeFolderId, accessToken)
        : Promise.resolve([]),
      progLangFolderId
        ? this.listDrivePillarFiles(progLangFolderId, accessToken)
        : Promise.resolve([]),
    ]);

    return {
      spreadsheet: {
        id: spreadsheetId,
        title: spreadsheetMeta.title,
        tabs: spreadsheetMeta.tabs,
      },
      drive: {
        folders: [
          {
            key: 'knowledge',
            id: knowledgeFolderId ?? '',
            name: 'Knowledge',
            files: knowledgeFiles,
          },
          {
            key: 'programming_language',
            id: progLangFolderId ?? '',
            name: 'Programming_Language',
            files: progLangFiles,
          },
        ],
      },
    };
  }

  async fetchAll(
    overrides: CmsSourceOverrides = {},
    scopeFilter: CmsSyncScopeFilter = {},
  ): Promise<RawCmsExtraction> {
    const accessToken = await this.getReadonlyAccessToken();
    const { spreadsheetId, knowledgeFolderId, progLangFolderId } = await this.resolveSourceIds(
      accessToken,
      overrides,
    );

    const hasSheetTabFilter = scopeFilter.sheetTabs !== undefined;
    const requestedTabSet = hasSheetTabFilter ? new Set(scopeFilter.sheetTabs) : null;
    const shouldFetchSheets = !hasSheetTabFilter || (requestedTabSet?.size ?? 0) > 0;

    const techStacks: ParsedTechStackRow[] = [];
    const tabsRead: string[] = [];
    let combinations: ParsedCombinationRow[] = [];
    let note: ParsedNoteData = { colors: [], terms: [] };
    let tutorial: RawCmsExtraction['tutorial'] = [];
    let calculator: RawCmsExtraction['calculator'] = [];

    if (shouldFetchSheets) {
      const availableTabs = await this.fetchSpreadsheetTabTitles(spreadsheetId, accessToken);
      const activeTabSet = new Set(
        availableTabs.filter(
          (title) => !title.startsWith('_') && (!requestedTabSet || requestedTabSet.has(title)),
        ),
      );

      for (const tab of TECH_STACK_TABS) {
        if (!activeTabSet.has(tab)) {
          continue;
        }
        const rows = await this.fetchSheetValues(spreadsheetId, tab, accessToken);
        techStacks.push(...parseTechStackSheet(tab, rows));
        tabsRead.push(tab);
      }

      if (activeTabSet.has(COMBINATION_TAB)) {
        const rows = await this.fetchSheetValues(spreadsheetId, COMBINATION_TAB, accessToken);
        combinations = parseCombinationSheet(rows, COMBINATION_TAB);
        tabsRead.push(COMBINATION_TAB);
      }

      if (activeTabSet.has(NOTE_TAB)) {
        const rows = await this.fetchSheetValues(spreadsheetId, NOTE_TAB, accessToken);
        note = parseNoteSheet(rows);
        tabsRead.push(NOTE_TAB);
      }

      if (activeTabSet.has(TUTORIAL_TAB)) {
        tutorial = parseTutorialSheet(
          await this.fetchSheetValues(spreadsheetId, TUTORIAL_TAB, accessToken),
        );
        tabsRead.push(TUTORIAL_TAB);
      }

      if (activeTabSet.has(CALCULATOR_TAB)) {
        calculator = parseCalculatorSheet(
          await this.fetchSheetValues(spreadsheetId, CALCULATOR_TAB, accessToken),
        );
        tabsRead.push(CALCULATOR_TAB);
      }
    }

    const driveNodes = await this.fetchFilteredDrivePillars(
      knowledgeFolderId,
      progLangFolderId,
      accessToken,
      scopeFilter,
    );

    return {
      techStacks,
      combinations,
      note,
      tutorial,
      calculator,
      skillNodes: driveNodes,
      metadata: {
        spreadsheetId,
        tabsRead,
        fetchedAt: new Date().toISOString(),
      },
    };
  }

  async fetchDriveOnly(
    overrides: CmsSourceOverrides = {},
    scopeFilter: CmsSyncScopeFilter = {},
  ): Promise<{ skillNodes: ParsedDriveSkillNode[]; fetchedAt: string }> {
    const accessToken = await this.getReadonlyAccessToken();
    const { knowledgeFolderId, progLangFolderId } = await this.resolveDriveFolderIds(
      accessToken,
      overrides,
    );

    const skillNodes = await this.fetchFilteredDrivePillars(
      knowledgeFolderId,
      progLangFolderId,
      accessToken,
      scopeFilter,
    );

    return {
      skillNodes,
      fetchedAt: new Date().toISOString(),
    };
  }

  async resolveDriveFolderIds(
    accessToken: string,
    overrides: CmsSourceOverrides = {},
  ): Promise<{
    knowledgeFolderId: string | null;
    progLangFolderId: string | null;
  }> {
    const explicitKnowledgeId =
      overrides.knowledgeFolderId?.trim() ||
      this.configService.get('GOOGLE_DRIVE_KNOWLEDGE_FOLDER_ID', { infer: true })?.trim() ||
      undefined;
    const explicitProgLangId =
      overrides.progLangFolderId?.trim() ||
      this.configService.get('GOOGLE_DRIVE_PROGLANG_FOLDER_ID', { infer: true })?.trim() ||
      undefined;

    if (explicitKnowledgeId && explicitProgLangId) {
      return {
        knowledgeFolderId: explicitKnowledgeId,
        progLangFolderId: explicitProgLangId,
      };
    }

    const rootFolderId =
      this.configService.get('GOOGLE_DRIVE_ROOT_FOLDER_ID', { infer: true })?.trim() || undefined;
    if (!rootFolderId) {
      this.logger.warn(
        'GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured; skipping missing Drive folders.',
      );
      return {
        knowledgeFolderId: explicitKnowledgeId ?? null,
        progLangFolderId: explicitProgLangId ?? null,
      };
    }

    const rootChildren = await this.listFolderChildren(rootFolderId, accessToken);

    const knowledgeFolderId =
      explicitKnowledgeId ??
      this.findOptionalFolderMatch(
        rootChildren.filter(
          (entry) => entry.name === 'Knowledge' && entry.mimeType === GOOGLE_FOLDER_MIME,
        ),
        'Knowledge',
        rootFolderId,
      );

    const progLangFolderId =
      explicitProgLangId ??
      this.findOptionalFolderMatch(
        rootChildren.filter(
          (entry) =>
            entry.name === 'Programming_Language' && entry.mimeType === GOOGLE_FOLDER_MIME,
        ),
        'Programming_Language',
        rootFolderId,
      );

    return { knowledgeFolderId, progLangFolderId };
  }

  async resolveSourceIds(
    accessToken: string,
    overrides: CmsSourceOverrides = {},
  ): Promise<{
    spreadsheetId: string;
    knowledgeFolderId: string | null;
    progLangFolderId: string | null;
  }> {
    const explicitSheetId = overrides.frameworkSheetId?.trim() || undefined;
    const explicitKnowledgeId =
      overrides.knowledgeFolderId?.trim() ||
      this.configService.get('GOOGLE_DRIVE_KNOWLEDGE_FOLDER_ID', { infer: true })?.trim() ||
      undefined;
    const explicitProgLangId =
      overrides.progLangFolderId?.trim() ||
      this.configService.get('GOOGLE_DRIVE_PROGLANG_FOLDER_ID', { infer: true })?.trim() ||
      undefined;

    if (explicitSheetId && explicitKnowledgeId && explicitProgLangId) {
      return {
        spreadsheetId: explicitSheetId,
        knowledgeFolderId: explicitKnowledgeId,
        progLangFolderId: explicitProgLangId,
      };
    }

    const rootFolderId =
      this.configService.get('GOOGLE_DRIVE_ROOT_FOLDER_ID', { infer: true })?.trim() || undefined;
    if (!rootFolderId) {
      if (explicitSheetId) {
        this.logger.warn(
          'GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured; proceeding with explicit frameworkSheetId and empty Drive folders.',
        );
        return {
          spreadsheetId: explicitSheetId,
          knowledgeFolderId: explicitKnowledgeId ?? null,
          progLangFolderId: explicitProgLangId ?? null,
        };
      }
      throw new InternalServerErrorException(
        'GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured. Set GOOGLE_DRIVE_ROOT_FOLDER_ID and share the folder with the Service Account.',
      );
    }

    const rootChildren = await this.listFolderChildren(rootFolderId, accessToken);

    const knowledgeFolderId =
      explicitKnowledgeId ??
      this.findOptionalFolderMatch(
        rootChildren.filter(
          (entry) => entry.name === 'Knowledge' && entry.mimeType === GOOGLE_FOLDER_MIME,
        ),
        'Knowledge',
        rootFolderId,
      );

    const progLangFolderId =
      explicitProgLangId ??
      this.findOptionalFolderMatch(
        rootChildren.filter(
          (entry) =>
            entry.name === 'Programming_Language' && entry.mimeType === GOOGLE_FOLDER_MIME,
        ),
        'Programming_Language',
        rootFolderId,
      );

    const spreadsheetId =
      explicitSheetId ??
      (await this.discoverFrameworkSpreadsheet(rootFolderId, rootChildren, accessToken));

    return { spreadsheetId, knowledgeFolderId, progLangFolderId };
  }

  private async discoverFrameworkSpreadsheet(
    rootFolderId: string,
    rootChildren: readonly DriveFileEntry[],
    accessToken: string,
  ): Promise<string> {
    const matches: DriveFileEntry[] = rootChildren.filter(
      (entry) => entry.name === 'Framework' && entry.mimeType === GOOGLE_SPREADSHEET_MIME,
    );

    const level1Subfolders = rootChildren.filter(
      (entry) => entry.mimeType === GOOGLE_FOLDER_MIME && !entry.name.startsWith('_'),
    );

    const subfolderChildrenList = await Promise.all(
      level1Subfolders.map((folder) => this.listFolderChildren(folder.id, accessToken)),
    );

    for (const children of subfolderChildrenList) {
      for (const entry of children) {
        if (entry.name === 'Framework' && entry.mimeType === GOOGLE_SPREADSHEET_MIME) {
          matches.push(entry);
        }
      }
    }

    return this.assertUniqueDiscoveryMatch(
      matches,
      'Framework',
      GOOGLE_SPREADSHEET_MIME,
      rootFolderId,
    );
  }

  private findOptionalFolderMatch(
    matches: readonly DriveFileEntry[],
    name: string,
    rootFolderId: string,
  ): string | null {
    if (matches.length === 0) {
      this.logger.warn(
        `Drive folder "${name}" not found under root folder "${rootFolderId}". Returning empty nodes for this pillar.`,
      );
      return null;
    }
    if (matches.length > 1) {
      throw new BadGatewayException(
        `Auto-discovery failed: found ${matches.length} duplicate folders named "${name}" under root folder "${rootFolderId}". Remove duplicates before syncing.`,
      );
    }
    const discovered = matches[0]!;
    this.logger.log(`Auto-discovered "${name}" (${GOOGLE_FOLDER_MIME}) -> id=${discovered.id}`);
    return discovered.id;
  }

  private assertUniqueDiscoveryMatch(
    matches: readonly DriveFileEntry[],
    name: string,
    mimeType: string,
    rootFolderId: string,
  ): string {
    const kind = mimeType === GOOGLE_SPREADSHEET_MIME ? 'spreadsheet' : 'folder';
    if (matches.length === 0) {
      throw new InternalServerErrorException(
        `Auto-discovery failed: no ${kind} named "${name}" found under root folder "${rootFolderId}". Ensure it exists and the root folder is shared (Viewer) with the Service Account.`,
      );
    }

    if (matches.length > 1) {
      throw new InternalServerErrorException(
        `Auto-discovery failed: found ${matches.length} duplicate ${kind}s named "${name}" under root folder "${rootFolderId}". Remove duplicates before syncing.`,
      );
    }

    const discovered = matches[0]!;
    this.logger.log(`Auto-discovered "${name}" (${mimeType}) -> id=${discovered.id}`);
    return discovered.id;
  }

  private async getReadonlyAccessToken(): Promise<string> {
    const encoded = this.configService.get('GOOGLE_SERVICE_ACCOUNT_JSON_BASE64', { infer: true });
    if (!encoded) {
      throw new InternalServerErrorException('GOOGLE_SERVICE_ACCOUNT_JSON_BASE64 is not configured');
    }

    let credentials: ServiceAccountCredentials;
    try {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      credentials = JSON.parse(decoded) as ServiceAccountCredentials;
    } catch {
      // Never log decoded credential payload.
      throw new InternalServerErrorException(
        'Failed to decode GOOGLE_SERVICE_ACCOUNT_JSON_BASE64 credentials',
      );
    }

    if (!credentials.client_email || !credentials.private_key) {
      throw new InternalServerErrorException('Invalid Google Service Account credential fields');
    }

    const auth = new GoogleAuth({
      credentials,
      scopes: [...GOOGLE_READONLY_SCOPES],
    });
    const client = await auth.getClient();
    const tokenResponse = await client.getAccessToken();
    const token = tokenResponse.token;
    if (!token) {
      throw new InternalServerErrorException('Unable to acquire Google readonly access token');
    }
    return token;
  }

  private async fetchSpreadsheetMetadata(
    spreadsheetId: string,
    accessToken: string,
  ): Promise<{ title: string; tabs: SyncSourceTabInfo[] }> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(title,index)`;
    const data = await this.googleGetJson<SheetsMetadataResponse>(url, accessToken);
    const tabs: SyncSourceTabInfo[] = [];
    for (const [idx, sheet] of (data.sheets ?? []).entries()) {
      const title = sheet.properties?.title;
      if (typeof title === 'string' && title.length > 0 && !title.startsWith('_')) {
        tabs.push({
          name: title,
          index: typeof sheet.properties?.index === 'number' ? sheet.properties.index : idx,
        });
      }
    }
    return {
      title: data.properties?.title?.trim() || 'Framework',
      tabs,
    };
  }

  private async fetchSpreadsheetTabTitles(
    spreadsheetId: string,
    accessToken: string,
  ): Promise<string[]> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`;
    const data = await this.googleGetJson<SheetsMetadataResponse>(url, accessToken);
    return (data.sheets ?? [])
      .map((sheet) => sheet.properties?.title)
      .filter((title): title is string => typeof title === 'string' && title.length > 0);
  }

  private async fetchFilteredDrivePillars(
    knowledgeFolderId: string | null,
    progLangFolderId: string | null,
    accessToken: string,
    scopeFilter: CmsSyncScopeFilter,
  ): Promise<ParsedDriveSkillNode[]> {
    const hasDriveFilter =
      scopeFilter.driveFolderKeys !== undefined || scopeFilter.driveFileIds !== undefined;
    if (!hasDriveFilter) {
      const [knowledgeNodes, progLangNodes] = await Promise.all([
        this.fetchDrivePillar('Knowledge', knowledgeFolderId, accessToken),
        this.fetchDrivePillar('Programming_Language', progLangFolderId, accessToken),
      ]);
      return [...knowledgeNodes, ...progLangNodes];
    }

    const folderKeySet = new Set<DriveFolderKey>(scopeFilter.driveFolderKeys ?? []);
    const fileIdSet = new Set<string>(scopeFilter.driveFileIds ?? []);

    const includeKnowledgeAll = folderKeySet.has('knowledge');
    const includeProgLangAll = folderKeySet.has('programming_language');

    if (!includeKnowledgeAll && !includeProgLangAll && fileIdSet.size === 0) {
      return [];
    }

    const [knowledgeNodes, progLangNodes] = await Promise.all([
      includeKnowledgeAll || fileIdSet.size > 0
        ? this.fetchDrivePillar(
            'Knowledge',
            knowledgeFolderId,
            accessToken,
            includeKnowledgeAll ? null : fileIdSet,
          )
        : Promise.resolve([]),
      includeProgLangAll || fileIdSet.size > 0
        ? this.fetchDrivePillar(
            'Programming_Language',
            progLangFolderId,
            accessToken,
            includeProgLangAll ? null : fileIdSet,
          )
        : Promise.resolve([]),
    ]);

    return [...knowledgeNodes, ...progLangNodes];
  }

  private async listDrivePillarFiles(
    rootFolderId: string,
    accessToken: string,
  ): Promise<SyncSourceDriveFileInfo[]> {
    const files: SyncSourceDriveFileInfo[] = [];
    await this.collectDriveFiles(rootFolderId, [], accessToken, files);
    return files;
  }

  private async collectDriveFiles(
    folderId: string,
    categorySegments: readonly string[],
    accessToken: string,
    accumulator: SyncSourceDriveFileInfo[],
  ): Promise<void> {
    const entries = await this.listFolderChildren(folderId, accessToken);
    for (const entry of entries) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) {
        continue;
      }
      if (entry.mimeType === GOOGLE_FOLDER_MIME) {
        await this.collectDriveFiles(
          entry.id,
          [...categorySegments, entry.name],
          accessToken,
          accumulator,
        );
        continue;
      }
      if (!this.isSupportedDriveFile(entry)) {
        continue;
      }
      const displayName =
        categorySegments.length > 0 ? [...categorySegments, entry.name].join('/') : entry.name;
      accumulator.push({
        id: entry.id,
        name: displayName,
        mimeType: entry.mimeType,
      });
    }
  }

  private async fetchSheetValues(
    spreadsheetId: string,
    tabTitle: string,
    accessToken: string,
  ): Promise<string[][]> {
    const range = `'${tabTitle.replace(/'/g, "''")}'!A1:Z2000`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS`;
    const data = await this.googleGetJson<SheetsValuesResponse>(url, accessToken);
    return data.values ?? [];
  }

  private async fetchDrivePillar(
    pillar: DrivePillar,
    rootFolderId: string | null,
    accessToken: string,
    allowedFileIds: ReadonlySet<string> | null = null,
  ): Promise<ParsedDriveSkillNode[]> {
    if (!rootFolderId) {
      this.logger.warn(`Skipping Drive pillar "${pillar}" because folder ID is not configured.`);
      return [];
    }
    const nodes: ParsedDriveSkillNode[] = [];
    await this.walkDriveFolder(pillar, rootFolderId, [], accessToken, nodes, allowedFileIds);
    return nodes;
  }

  private async walkDriveFolder(
    pillar: DrivePillar,
    folderId: string,
    categorySegments: readonly string[],
    accessToken: string,
    accumulator: ParsedDriveSkillNode[],
    allowedFileIds: ReadonlySet<string> | null = null,
  ): Promise<void> {
    const entries = await this.listFolderChildren(folderId, accessToken);
    let sortIndex = 0;

    for (const entry of entries) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.')) {
        continue;
      }

      if (entry.mimeType === GOOGLE_FOLDER_MIME) {
        await this.walkDriveFolder(
          pillar,
          entry.id,
          [...categorySegments, entry.name],
          accessToken,
          accumulator,
          allowedFileIds,
        );
        continue;
      }

      if (allowedFileIds && !allowedFileIds.has(entry.id)) {
        continue;
      }

      if (this.isSpreadsheetDriveFile(entry)) {
        try {
          const tabs = await this.readDriveSpreadsheetTabs(entry, accessToken);
          const category = categorySegments[0] ?? 'General';
          const parsedNodes =
            pillar === 'Programming_Language'
              ? parseProgrammingLanguageWorkbook({
                  pillar,
                  language: category,
                  fileName: entry.name,
                  tabs,
                })
              : parseKnowledgeSpreadsheetToNodes({
                  category,
                  fileName: entry.name,
                  tabs,
                });
          accumulator.push(...parsedNodes);
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `Skipping Drive spreadsheet "${entry.name}" due to read error: ${reason}`,
          );
        }
        continue;
      }

      let contentMd: string | null;
      try {
        contentMd = await this.readDriveFileContent(entry, accessToken);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Skipping Drive file "${entry.name}" due to read error: ${reason}`);
        continue;
      }
      if (contentMd === null) {
        continue;
      }

      const category = categorySegments[0] ?? 'General';
      const frontmatter = parseDriveFrontmatter(contentMd, entry.description);
      const fallbackTitle = entry.name.replace(/\.(md|txt)$/i, '').trim();
      const title = frontmatter.title || fallbackTitle;
      const sourcePath = [pillar, ...categorySegments, entry.name].join('/');

      sortIndex += 1;
      accumulator.push({
        pillar,
        category,
        title,
        sourcePath,
        contentMd,
        contentHash: computeDriveContentHash(contentMd),
        byColor: frontmatter.byColor,
        sortOrder: frontmatter.sortOrder ?? sortIndex,
      });
    }
  }

  private async listFolderChildren(
    folderId: string,
    accessToken: string,
  ): Promise<DriveFileEntry[]> {
    const allFiles: DriveFileEntry[] = [];
    let pageToken: string | undefined;

    do {
      const q = `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
      const params = new URLSearchParams({
        q,
        fields: 'nextPageToken,files(id,name,mimeType,description)',
        pageSize: '200',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      const url = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
      const res = await this.googleGetJson<DriveListResponse>(url, accessToken);
      if (res.files) {
        allFiles.push(...res.files);
      }
      pageToken = res.nextPageToken;
    } while (pageToken);

    return allFiles;
  }

  private isSpreadsheetDriveFile(entry: DriveFileEntry): boolean {
    return (
      entry.mimeType === GOOGLE_SPREADSHEET_MIME ||
      entry.mimeType === XLSX_MIME ||
      /\.xlsx$/i.test(entry.name)
    );
  }

  private isSupportedDriveFile(entry: DriveFileEntry): boolean {
    if (entry.mimeType === GOOGLE_DOC_MIME || this.isSpreadsheetDriveFile(entry)) {
      return true;
    }
    return (
      entry.mimeType === 'text/markdown' ||
      entry.mimeType === 'text/plain' ||
      /\.(md|txt)$/i.test(entry.name)
    );
  }

  private async readDriveSpreadsheetTabs(
    entry: DriveFileEntry,
    accessToken: string,
  ): Promise<WorkbookTabRows[]> {
    if (entry.mimeType === GOOGLE_SPREADSHEET_MIME) {
      const tabTitles = await this.fetchSpreadsheetTabTitles(entry.id, accessToken);
      const tabs: WorkbookTabRows[] = [];
      for (const tabTitle of tabTitles) {
        if (tabTitle.startsWith('_')) {
          continue;
        }
        const rows = await this.fetchSheetValues(entry.id, tabTitle, accessToken);
        tabs.push({ name: tabTitle, rows });
      }
      return tabs;
    }

    const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(entry.id)}?alt=media&supportsAllDrives=true`;
    const buffer = await this.googleGetBuffer(mediaUrl, accessToken);
    return extractWorkbookTabsFromXlsx(buffer);
  }

  private async readDriveFileContent(
    entry: DriveFileEntry,
    accessToken: string,
  ): Promise<string | null> {
    if (entry.mimeType === GOOGLE_DOC_MIME) {
      const mdUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(entry.id)}/export?mimeType=${encodeURIComponent('text/markdown')}`;
      const mdResponse = await fetch(mdUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (mdResponse.ok) {
        return mdResponse.text();
      }

      const txtUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(entry.id)}/export?mimeType=${encodeURIComponent('text/plain')}`;
      return this.googleGetText(txtUrl, accessToken);
    }

    if (!this.isSupportedDriveFile(entry)) {
      this.logger.warn(`Skipping unsupported/binary Drive file "${entry.name}" (${entry.mimeType})`);
      return null;
    }

    const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(entry.id)}?alt=media&supportsAllDrives=true`;
    return this.googleGetText(mediaUrl, accessToken);
  }

  private async googleGetJson<T>(url: string, accessToken: string): Promise<T> {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new BadGatewayException(
        `Google Workspace readonly GET failed with status ${response.status}`,
      );
    }
    return (await response.json()) as T;
  }

  private async googleGetText(url: string, accessToken: string): Promise<string> {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new BadGatewayException(
        `Google Drive readonly export/download failed with status ${response.status}`,
      );
    }
    return response.text();
  }

  private async googleGetBuffer(url: string, accessToken: string): Promise<Buffer> {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new BadGatewayException(
        `Google Drive readonly binary download failed with status ${response.status}`,
      );
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }
}
