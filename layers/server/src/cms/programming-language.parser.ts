import { createHash } from 'node:crypto';
import * as XLSX from 'xlsx';
import {
  PROGRAMMING_LANGUAGE_LEVELS,
  PROGRAMMING_LANGUAGE_SKIP_TABS,
} from './cms.constants.js';
import type { DrivePillar, ParsedDriveSkillNode } from './cms.types.js';
import { normalizeHeader, stripVietnameseDiacritics } from './google-sheets.parser.js';

export interface WorkbookTabRows {
  name: string;
  rows: string[][];
}

interface LessonHeaderColumns {
  headerRowIndex: number;
  sttIdx: number | undefined;
  nameIdx: number;
  goalIdx: number;
  topicIdx: number | undefined;
  urlIdx: number | undefined;
  commentIdx: number | undefined;
}

function toSlugSegment(input: string): string {
  return stripVietnameseDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeYamlValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function hashContent(contentMd: string): string {
  return createHash('sha256')
    .update(contentMd.replace(/\r\n/g, '\n').trim())
    .digest('hex');
}

function getCell(row: readonly string[], idx: number | undefined): string {
  if (idx === undefined || idx < 0 || idx >= row.length) {
    return '';
  }
  return (row[idx] ?? '').trim();
}

function findHeaderIdx(
  normalizedHeaders: readonly string[],
  aliases: readonly string[],
): number | undefined {
  for (const alias of aliases) {
    const idx = normalizedHeaders.indexOf(alias);
    if (idx !== -1) {
      return idx;
    }
  }
  return undefined;
}

export function isValidHttpReferenceUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function findLessonHeaderColumns(rows: readonly string[][]): LessonHeaderColumns | null {
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
    const row = rows[rowIdx] ?? [];
    const normalized = row.map((cell) => normalizeHeader(cell));
    const nameIdx = findHeaderIdx(normalized, ['ten', 'name', 'title']);
    const goalIdx = findHeaderIdx(normalized, ['muc tieu', 'goal', 'objective', 'summary']);
    if (nameIdx !== undefined && goalIdx !== undefined) {
      return {
        headerRowIndex: rowIdx,
        sttIdx: findHeaderIdx(normalized, ['stt', 'no', 'order']),
        nameIdx,
        goalIdx,
        topicIdx: findHeaderIdx(normalized, ['chu de', 'topic', 'category']),
        urlIdx: findHeaderIdx(normalized, ['url', 'link', 'github', 'reference url']),
        commentIdx: findHeaderIdx(normalized, ['comment', 'ghi chu', 'note', 'practice note']),
      };
    }
  }
  return null;
}

function cellToString(cell: unknown): string {
  if (typeof cell === 'string') return cell.trim();
  if (typeof cell === 'number' || typeof cell === 'boolean') return String(cell);
  if (cell instanceof Date) return cell.toISOString();
  return '';
}

export function extractWorkbookTabsFromXlsx(buffer: Buffer): WorkbookTabRows[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const tabs: WorkbookTabRows[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      continue;
    }
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: true,
    });
    const rows = rawRows.map((row) =>
      Array.isArray(row) ? row.map((cell) => cellToString(cell)) : [],
    );
    tabs.push({ name: sheetName, rows });
  }

  return tabs;
}

function buildLessonMarkdown(params: {
  pillar: DrivePillar;
  language: string;
  level: string;
  topic: string;
  orderIndex: number;
  summary: string;
  practiceNote: string | null;
  referenceUrl: string | null;
}): string {
  const frontmatterLines = [
    '---',
    `pillar: "${escapeYamlValue(params.pillar)}"`,
    `language: "${escapeYamlValue(params.language)}"`,
    `level: "${escapeYamlValue(params.level)}"`,
    `topic: "${escapeYamlValue(params.topic)}"`,
    `order_index: ${params.orderIndex}`,
  ];
  if (params.referenceUrl) {
    frontmatterLines.push(`reference_url: "${escapeYamlValue(params.referenceUrl)}"`);
  }
  frontmatterLines.push('---');

  const sections = [
    frontmatterLines.join('\n'),
    `## Mục tiêu bài học\n${params.summary || 'Đang cập nhật mục tiêu bài học.'}`,
  ];

  if (params.practiceNote) {
    sections.push(`## Gợi ý thực hành\n${params.practiceNote}`);
  }
  if (params.referenceUrl) {
    sections.push(`## Mã nguồn tham khảo\n[${params.referenceUrl}](${params.referenceUrl})`);
  }

  return sections.join('\n\n');
}

function parseTabLessons(params: {
  pillar: DrivePillar;
  language: string;
  fileName: string;
  level: string;
  levelIndex: number;
  rows: readonly string[][];
}): ParsedDriveSkillNode[] {
  const headerCols = findLessonHeaderColumns(params.rows);
  if (!headerCols) {
    return [];
  }

  const nodes: ParsedDriveSkillNode[] = [];
  let seq = 0;

  for (let i = headerCols.headerRowIndex + 1; i < params.rows.length; i += 1) {
    const row = params.rows[i] ?? [];
    const title = getCell(row, headerCols.nameIdx);
    if (!title) {
      continue;
    }

    seq += 1;
    const sttRaw = getCell(row, headerCols.sttIdx);
    const parsedStt = sttRaw ? Number.parseInt(sttRaw, 10) : Number.NaN;
    const orderIndex = Number.isFinite(parsedStt) && parsedStt > 0 ? parsedStt : seq;

    const summary = getCell(row, headerCols.goalIdx);
    const topic = getCell(row, headerCols.topicIdx) || 'Chung';
    const referenceUrl = getCell(row, headerCols.urlIdx) || null;
    const practiceNote = getCell(row, headerCols.commentIdx) || null;

    const cleanFileName = params.fileName.replace(/\.xlsx$/i, '').trim();
    const lessonSegment = `${String(orderIndex).padStart(2, '0')}-${toSlugSegment(title) || seq}`;
    const sourcePath = [
      params.pillar,
      params.language,
      cleanFileName,
      params.level,
      topic,
      lessonSegment,
    ].join('/');

    const contentMd = buildLessonMarkdown({
      pillar: params.pillar,
      language: params.language,
      level: params.level,
      topic,
      orderIndex,
      summary,
      practiceNote,
      referenceUrl,
    });

    nodes.push({
      pillar: params.pillar,
      category: params.language,
      title,
      sourcePath,
      contentMd,
      contentHash: hashContent(contentMd),
      byColor: null,
      sortOrder: params.levelIndex * 1000 + orderIndex,
      level: params.level,
      topic,
      summary,
      practiceNote,
      referenceUrl,
      orderIndex,
    });
  }

  return nodes;
}

export function parseProgrammingLanguageWorkbook(params: {
  pillar: DrivePillar;
  language: string;
  fileName: string;
  tabs: readonly WorkbookTabRows[];
}): ParsedDriveSkillNode[] {
  const tabByLowerName = new Map<string, WorkbookTabRows>();
  for (const tab of params.tabs) {
    const lower = tab.name.trim().toLowerCase();
    if (!lower || lower.startsWith('_') || PROGRAMMING_LANGUAGE_SKIP_TABS.has(lower)) {
      continue;
    }
    tabByLowerName.set(lower, tab);
  }

  const results: ParsedDriveSkillNode[] = [];

  for (let levelIdx = 0; levelIdx < PROGRAMMING_LANGUAGE_LEVELS.length; levelIdx += 1) {
    const canonicalLevel = PROGRAMMING_LANGUAGE_LEVELS[levelIdx]!;
    const matchedTab = tabByLowerName.get(canonicalLevel.toLowerCase());
    if (!matchedTab) {
      continue;
    }

    const parsed = parseTabLessons({
      pillar: params.pillar,
      language: params.language,
      fileName: params.fileName,
      level: canonicalLevel,
      levelIndex: levelIdx,
      rows: matchedTab.rows,
    });
    results.push(...parsed);
  }

  return results;
}

export function parseKnowledgeSpreadsheetToNodes(params: {
  category: string;
  fileName: string;
  tabs: readonly WorkbookTabRows[];
}): ParsedDriveSkillNode[] {
  const structuredNodes: ParsedDriveSkillNode[] = [];
  const markdownSections: string[] = [];

  for (let idx = 0; idx < params.tabs.length; idx += 1) {
    const tab = params.tabs[idx]!;
    const lower = tab.name.trim().toLowerCase();
    if (!lower || lower.startsWith('_') || PROGRAMMING_LANGUAGE_SKIP_TABS.has(lower)) {
      continue;
    }

    const headerCols = findLessonHeaderColumns(tab.rows);
    if (headerCols) {
      const parsed = parseTabLessons({
        pillar: 'Knowledge',
        language: params.category,
        fileName: params.fileName,
        level: tab.name.trim(),
        levelIndex: idx,
        rows: tab.rows,
      });
      structuredNodes.push(...parsed);
      continue;
    }

    const nonEmptyRows = tab.rows.filter((r) => r.some((cell) => cell.length > 0));
    if (nonEmptyRows.length > 0) {
      const lines = nonEmptyRows.map((r) => `- ${r.filter(Boolean).join(' | ')}`);
      markdownSections.push(`## ${tab.name}\n\n${lines.join('\n')}`);
    }
  }

  if (structuredNodes.length > 0) {
    return structuredNodes;
  }

  if (markdownSections.length === 0) {
    return [];
  }

  const cleanTitle = params.fileName.replace(/\.xlsx$/i, '').trim();
  const contentMd = `# ${cleanTitle}\n\n${markdownSections.join('\n\n')}`;
  return [
    {
      pillar: 'Knowledge',
      category: params.category,
      title: cleanTitle,
      sourcePath: ['Knowledge', params.category, params.fileName].join('/'),
      contentMd,
      contentHash: hashContent(contentMd),
      byColor: null,
      sortOrder: 1,
    },
  ];
}
