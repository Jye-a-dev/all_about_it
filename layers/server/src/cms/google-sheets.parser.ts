import { COMBINATION_TAB, LAYER_DEFAULT_PORTS } from './cms.constants.js';
import type {
  ParsedCalculatorRule,
  ParsedCombinationRow,
  ParsedNoteColorRow,
  ParsedNoteData,
  ParsedNoteTermRow,
  ParsedTechStackRow,
  ParsedTutorialRule,
} from './cms.types.js';

export function stripVietnameseDiacritics(input: string): string {
  return input
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeHeader(header: string | undefined): string {
  if (!header) {
    return '';
  }
  return stripVietnameseDiacritics(header)
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCell(row: readonly string[], index: number | undefined): string {
  if (index === undefined || index < 0 || index >= row.length) {
    return '';
  }
  return (row[index] ?? '').trim();
}

function findColumnIndex(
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

export function parseTechStackSheet(
  tabName: string,
  rows: readonly string[][],
): ParsedTechStackRow[] {
  if (rows.length <= 1) {
    return [];
  }

  const headerRow = rows[0] ?? [];
  const headers = headerRow.map((cell) => normalizeHeader(cell));

  let nameIdx = findColumnIndex(headers, ['name', 'ten']);
  // Tab Client may have a count like "8" in cell A1 instead of the "Name" header.
  const firstHeaderRaw = (headerRow[0] ?? '').trim();
  if (nameIdx === undefined && /^\d+$/.test(firstHeaderRaw)) {
    nameIdx = 0;
  }
  if (nameIdx === undefined) {
    return [];
  }

  const languageIdx = findColumnIndex(headers, ['language', 'lang']);
  const urlIdx = findColumnIndex(headers, ['url', 'repo url', 'repourl', 'github']);
  const ratingIdx = findColumnIndex(headers, ['rating', 'rating score', 'score']);
  const scaleIdx = findColumnIndex(headers, ['scale', 'scales']);
  const byColorIdx = findColumnIndex(headers, ['by color', 'bycolor', 'color']);
  const typeIdx = findColumnIndex(headers, ['type', 'arch type', 'archtype']);
  const commentIdx = findColumnIndex(headers, ['comment', 'note', 'description']);
  const idIdx = findColumnIndex(headers, ['id', 'slug']);
  const overviewIdx = findColumnIndex(headers, [
    'tong quan',
    'overview',
    'architecture overview',
    'vai tro kien truc',
    'tong quan & vai tro kien truc',
  ]);
  const whenToUseIdx = findColumnIndex(headers, [
    'khi nao nen dung',
    'when to use',
    'good for',
    'nen dung',
  ]);
  const whenToAvoidIdx = findColumnIndex(headers, [
    'khi nao nen tranh',
    'when to avoid',
    'avoid when',
    'nen tranh',
  ]);

  const layer = tabName.trim().toLowerCase();
  const defaultPort = LAYER_DEFAULT_PORTS[layer] ?? null;
  const results: ParsedTechStackRow[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const name = getCell(row, nameIdx);
    if (!name) {
      continue;
    }

    const scaleRaw = getCell(row, scaleIdx);
    const scaleTags = scaleRaw
      ? scaleRaw
          .split(/[,/;]+/)
          .map((tag) => tag.trim())
          .filter((tag) => tag.length > 0)
      : [];

    const repoUrl = getCell(row, urlIdx) || null;
    const ratingRaw = getCell(row, ratingIdx) || null;
    const language = getCell(row, languageIdx) || null;
    const byColor = getCell(row, byColorIdx) || null;
    const archType = getCell(row, typeIdx) || null;
    const comment = getCell(row, commentIdx) || null;
    const explicitId = getCell(row, idIdx) || null;
    const architectureOverview = getCell(row, overviewIdx) || null;
    const whenToUse = getCell(row, whenToUseIdx) || null;
    const whenToAvoid = getCell(row, whenToAvoidIdx) || null;

    results.push({
      sheetTab: tabName,
      rowNumber: i + 1,
      layer,
      name,
      language,
      repoUrl,
      ratingRaw,
      scaleTags,
      byColor,
      archType,
      comment,
      defaultPort,
      explicitId,
      architectureOverview,
      whenToUse,
      whenToAvoid,
    });
  }

  return results;
}

export function parseCombinationSheet(
  rows: readonly string[][],
  tabName = COMBINATION_TAB,
): ParsedCombinationRow[] {
  if (rows.length <= 1) {
    return [];
  }

  const headers = (rows[0] ?? []).map((cell) => normalizeHeader(cell));
  const fieldIdx = findColumnIndex(headers, ['field', 'linh vuc']);
  const nameIdx = findColumnIndex(headers, ['name', 'ten']);
  if (nameIdx === undefined) {
    return [];
  }

  const explainIdx = findColumnIndex(headers, ['explain', 'explanation', 'giai thich']);
  const formulaIdx = findColumnIndex(headers, ['formula', 'cong thuc']);
  const scaleIdx = findColumnIndex(headers, ['scale']);
  const startUpIdx = findColumnIndex(headers, ['start up', 'startup']);
  const damhIdx = findColumnIndex(headers, ['damh']);
  const datnIdx = findColumnIndex(headers, ['datn']);
  const idIdx = findColumnIndex(headers, ['id', 'slug']);

  const results: ParsedCombinationRow[] = [];
  let lastField = '';

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const currentField = getCell(row, fieldIdx);
    if (currentField) {
      lastField = currentField;
    }

    const name = getCell(row, nameIdx);
    if (!name) {
      continue;
    }

    results.push({
      sheetTab: tabName,
      rowNumber: i + 1,
      field: lastField || 'General',
      name,
      explain: getCell(row, explainIdx) || null,
      formula: getCell(row, formulaIdx) || null,
      scale: getCell(row, scaleIdx) || null,
      startUp: getCell(row, startUpIdx) || null,
      damh: getCell(row, damhIdx) || null,
      datn: getCell(row, datnIdx) || null,
      explicitId: getCell(row, idIdx) || null,
    });
  }

  return results;
}

export function parseNoteSheet(rows: readonly string[][]): ParsedNoteData {
  if (rows.length <= 1) {
    return { colors: [], terms: [] };
  }

  const headers = (rows[0] ?? []).map((cell) => normalizeHeader(cell));
  const colorCodeIdx = findColumnIndex(headers, ['ma mau', 'color code', 'by color', 'color']);
  const colorGroupIdx = findColumnIndex(headers, [
    'nhom phan loai',
    'phan loai',
    'group',
    'category',
  ]);
  const termIdx = findColumnIndex(headers, ['thuat ngu', 'term', 'keyword']);
  const explainIdx = findColumnIndex(headers, ['giai thich', 'explain', 'explanation']);

  const colors: ParsedNoteColorRow[] = [];
  const terms: ParsedNoteTermRow[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const code = getCell(row, colorCodeIdx);
    const group = getCell(row, colorGroupIdx);
    if (code) {
      colors.push({ code, group });
    }

    const term = getCell(row, termIdx);
    const explanation = getCell(row, explainIdx);
    if (term) {
      terms.push({ term, explanation });
    }
  }

  return { colors, terms };
}

export function parseTutorialSheet(rows: readonly string[][]): ParsedTutorialRule[] {
  if (rows.length <= 1) {
    return [];
  }

  const headers = (rows[0] ?? []).map((cell) => normalizeHeader(cell));
  const sectionIdx = findColumnIndex(headers, ['section', 'category', 'nhom', 'type']) ?? 0;
  const keyIdx = findColumnIndex(headers, ['key', 'rule', 'port', 'layer', 'name']) ?? 1;
  const valueIdx = findColumnIndex(headers, ['value', 'convention', 'quy uoc', 'detail']) ?? 2;
  const noteIdx = findColumnIndex(headers, ['note', 'comment', 'ghi chu']);

  const rules: ParsedTutorialRule[] = [];
  let lastSection = 'General';

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const sectionCell = getCell(row, sectionIdx);
    if (sectionCell) {
      lastSection = sectionCell;
    }

    const key = getCell(row, keyIdx);
    const value = getCell(row, valueIdx);
    if (!key && !value) {
      continue;
    }

    rules.push({
      section: lastSection,
      key: key || lastSection,
      value,
      note: getCell(row, noteIdx) || null,
    });
  }

  return rules;
}

export function parseCalculatorSheet(rows: readonly string[][]): ParsedCalculatorRule[] {
  if (rows.length <= 1) {
    return [];
  }

  const headers = (rows[0] ?? []).map((cell) => normalizeHeader(cell));
  const categoryIdx = findColumnIndex(headers, ['category', 'field', 'nhom', 'type']) ?? 0;
  const keyIdx = findColumnIndex(headers, ['key', 'id', 'code']) ?? 1;
  const labelIdx = findColumnIndex(headers, ['label', 'name', 'ten']) ?? 2;
  const valueIdx = findColumnIndex(headers, ['value', 'formula', 'rule', 'weight']) ?? 3;
  const descIdx = findColumnIndex(headers, ['description', 'explain', 'note']);

  const rules: ParsedCalculatorRule[] = [];
  let lastCategory = 'General';

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? [];
    const catCell = getCell(row, categoryIdx);
    if (catCell) {
      lastCategory = catCell;
    }

    const key = getCell(row, keyIdx);
    const label = getCell(row, labelIdx);
    const value = getCell(row, valueIdx);
    if (!key && !label && !value) {
      continue;
    }

    rules.push({
      category: lastCategory,
      key: key || label || `rule-${i}`,
      label: label || key || `rule-${i}`,
      value,
      description: getCell(row, descIdx) || null,
    });
  }

  return rules;
}
