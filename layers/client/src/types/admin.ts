import type { Role } from "@/config/rbac.config";

export type TemplateStatus = "APPROVED" | "PENDING_REVIEW" | "ARCHIVED";

export type SyncSource = "GOOGLE_SHEETS" | "GOOGLE_DRIVE" | "GITHUB_TELEMETRY";

export type SyncStatus = "RUNNING" | "SUCCESS" | "FAILED" | "ROLLED_BACK";

export type SyncSourceScope = "all" | "sheets" | "drive";
export type DriveFolderKey = "knowledge" | "programming_language";

export interface SyncSourceTabInfo {
  name: string;
  index: number;
}

export interface SyncSourceDriveFileInfo {
  id: string;
  name: string;
  mimeType: string;
}

export interface SyncSourceDriveFolderInfo {
  key: DriveFolderKey;
  id: string;
  name: string;
  files: SyncSourceDriveFileInfo[];
}

export interface SyncSourcesResponse {
  spreadsheet: {
    id: string;
    title: string;
    tabs: SyncSourceTabInfo[];
  };
  drive: {
    folders: SyncSourceDriveFolderInfo[];
  };
}

export interface CmsValidationErrorDetail {
  sheetTab: string;
  rowNumber: number;
  field: string;
  message: string;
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

export interface TriggerSyncRequest {
  source?: SyncSourceScope;
  dryRun?: boolean;
  async?: boolean;
  frameworkSheetId?: string;
  knowledgeFolderId?: string;
  progLangFolderId?: string;
  sheetTabs?: string[];
  driveFolderKeys?: DriveFolderKey[];
  driveFileIds?: string[];
}

export type SyncDiffEntityType = "TechStack" | "SkillNode" | "Combination";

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

export interface SyncExecutionResponse {
  versionHash: string;
  snapshotId: string | null;
  recordsProcessed: number;
  durationMs: number;
  dryRun: boolean;
  driveStats?: DriveSyncStats;
  diff?: SyncDiffResult;
}

export interface AsyncSyncAcceptedResponse {
  queued: boolean;
  jobId: string;
  queue: string;
}

export interface BackgroundSyncAcceptedResponse {
  syncLogId: string;
  status: "RUNNING";
  dryRun: false;
}

export interface AdminLastSyncSummary {
  id: string;
  source: string;
  status: string;
  recordsProcessed: number;
  durationMs: number | null;
  createdAt: string;
}

export interface AdminDashboardStats {
  totalUsers: number;
  usersByRole: Record<Role, number>;
  activeTechStacks: number;
  totalSkillNodes: number;
  totalPresets: number;
  totalKnowledgeChunks: number;
  activeRegistryVersionHash: string | null;
  lastSync: AdminLastSyncSummary | null;
}

export interface SyncLogRecord {
  id: string;
  source: SyncSource;
  status: SyncStatus;
  recordsProcessed: number;
  durationMs: number | null;
  versionHash?: string | null;
  finishedAt?: string | null;
  errorMessage?: string | null;
  errorDetailsJson?: CmsValidationErrorDetail[] | Record<string, unknown> | null;
  createdAt: string;
  triggeredBy?: {
    id: string;
    username: string;
    avatarUrl: string | null;
  } | null;
  snapshot?: {
    id: string;
    versionHash: string;
    isActive: boolean;
  } | null;
}

export interface PaginatedSyncLogsResult {
  items: SyncLogRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminUserRecord {
  id: string;
  githubId: string | null;
  username: string;
  email: string | null;
  avatarUrl: string | null;
  role: Role;
  createdAt: string;
  updatedAt: string;
  _count?: {
    presets: number;
    skillProgress: number;
    aiLogs: number;
  };
}

export interface PaginatedAdminUsersResult {
  items: AdminUserRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateTechStackRequest {
  slug?: string;
  layer: string;
  name: string;
  language?: string;
  repoUrl?: string;
  defaultPort?: number | null;
  byColor?: string;
  archType?: string;
  scaleTags?: string[];
  ratingScore?: number;
  architectureOverview?: string | null;
  whenToUse?: string | null;
  whenToAvoid?: string | null;
  detailNotes?: string | null;
  status?: TemplateStatus;
  isActive?: boolean;
}

export interface UpdateStackDetailRequest {
  architectureOverview?: string | null;
  whenToUse?: string | null;
  whenToAvoid?: string | null;
  detailNotes?: string | null;
}

export type UpdateTechStackRequest = Partial<CreateTechStackRequest>;
