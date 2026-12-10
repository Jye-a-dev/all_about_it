export type DrivePillar = 'Knowledge' | 'Programming_Language';
export type SyncSourceScope = 'all' | 'sheets' | 'drive';

export interface CmsSourceOverrides {
  frameworkSheetId?: string;
  knowledgeFolderId?: string;
  progLangFolderId?: string;
}

export interface DriveSyncStats {
  filesScanned: number;
  filesUpdated: number;
  filesSkippedUnchanged: number;
  filesDeleted: number;
  chunksUpserted: number;
  embeddingsGenerated: number;
  durationMs: number;
}

export interface ParsedTechStackRow {
  sheetTab: string;
  rowNumber: number;
  layer: string;
  name: string;
  language: string | null;
  repoUrl: string | null;
  ratingRaw: string | null;
  scaleTags: string[];
  byColor: string | null;
  archType: string | null;
  comment: string | null;
  defaultPort: number | null;
  explicitId: string | null;
}

export interface ParsedCombinationRow {
  sheetTab: string;
  rowNumber: number;
  field: string;
  name: string;
  explain: string | null;
  formula: string | null;
  scale: string | null;
  startUp: string | null;
  damh: string | null;
  datn: string | null;
  explicitId: string | null;
}

export interface ParsedNoteColorRow {
  code: string;
  group: string;
}

export interface ParsedNoteTermRow {
  term: string;
  explanation: string;
}

export interface ParsedNoteData {
  colors: ParsedNoteColorRow[];
  terms: ParsedNoteTermRow[];
}

export interface ParsedTutorialRule {
  section: string;
  key: string;
  value: string;
  note: string | null;
}

export interface ParsedCalculatorRule {
  category: string;
  key: string;
  label: string;
  value: string;
  description: string | null;
}

export interface ParsedDriveSkillNode {
  pillar: DrivePillar;
  category: string;
  title: string;
  sourcePath: string;
  contentMd: string;
  contentHash?: string;
  byColor: string | null;
  sortOrder: number;
}

export interface RawCmsExtraction {
  techStacks: ParsedTechStackRow[];
  combinations: ParsedCombinationRow[];
  note: ParsedNoteData;
  tutorial: ParsedTutorialRule[];
  calculator: ParsedCalculatorRule[];
  skillNodes: ParsedDriveSkillNode[];
  metadata: {
    spreadsheetId: string;
    tabsRead: string[];
    fetchedAt: string;
  };
}

export interface CmsValidationErrorDetail {
  sheetTab: string;
  rowNumber: number;
  field: string;
  message: string;
}

export interface ValidatedTechStack {
  slug: string;
  layer: string;
  name: string;
  language: string | null;
  repoUrl: string | null;
  defaultPort: number | null;
  byColor: string | null;
  archType: string | null;
  scaleTags: string[];
  ratingScore: number;
  comment: string | null;
}

export interface ValidatedCombination {
  slug: string;
  field: string;
  name: string;
  explain: string | null;
  formula: string | null;
  scale: string | null;
  startUp: string | null;
  damh: string | null;
  datn: string | null;
}

export interface ValidatedSkillNode {
  slug: string;
  pillar: DrivePillar;
  category: string;
  title: string;
  byColor: string | null;
  sourcePath: string;
  contentMd: string;
  contentHash?: string;
  sortOrder: number;
}

export interface ValidatedRegistryPayload {
  version: string;
  generatedAt: string;
  techStacks: ValidatedTechStack[];
  combinations: ValidatedCombination[];
  note: ParsedNoteData;
  tutorial: ParsedTutorialRule[];
  calculator: ParsedCalculatorRule[];
  skillsTree: ValidatedSkillNode[];
}

export type SyncDiffEntityType = 'TechStack' | 'SkillNode' | 'Combination';

export interface SyncDiffFieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface SyncDiffAddedItem {
  entityType: SyncDiffEntityType;
  slug: string;
  name: string;
  layer?: string;
  sheetTab?: string;
}

export interface SyncDiffChangedItem {
  entityType: SyncDiffEntityType;
  slug: string;
  name: string;
  layer?: string;
  changes: SyncDiffFieldChange[];
}

export interface SyncDiffRemovedItem {
  entityType: SyncDiffEntityType;
  slug: string;
  name: string;
  layer?: string;
}

export interface SyncDiffSummary {
  addedCount: number;
  changedCount: number;
  removedCount: number;
  unchangedCount: number;
}

export interface SyncDiffResult {
  summary: SyncDiffSummary;
  added: SyncDiffAddedItem[];
  changed: SyncDiffChangedItem[];
  removed: SyncDiffRemovedItem[];
}
