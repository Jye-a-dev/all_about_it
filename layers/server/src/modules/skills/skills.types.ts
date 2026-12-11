export interface CachedSkillNode {
  id: string;
  slug: string;
  pillar: string;
  category: string;
  title: string;
  byColor: string | null;
  sourcePath: string | null;
  contentMd?: string;
  parentId: string | null;
  sortOrder: number;
  isAdminEdited?: boolean;
}

export interface CachedUserProgressItem {
  nodeId: string;
  completed: boolean;
  updatedAt: string;
}

export interface SkillTreeNode {
  id: string;
  slug: string;
  pillar: string;
  category: string;
  title: string;
  byColor: string | null;
  sourcePath: string | null;
  parentId: string | null;
  sortOrder: number;
  completed: boolean;
  updatedAt: string | null;
  level?: string | null;
  topic?: string | null;
  summary?: string | null;
  practiceNote?: string | null;
  referenceUrl?: string | null;
  orderIndex?: number | null;
  isAdminEdited?: boolean;
  children: SkillTreeNode[];
}

export interface SkillNodeDetail {
  id: string;
  slug: string;
  pillar: string;
  category: string;
  title: string;
  byColor: string | null;
  sourcePath: string | null;
  contentMd: string;
  parentId: string | null;
  sortOrder: number;
  level?: string | null;
  topic?: string | null;
  summary?: string | null;
  practiceNote?: string | null;
  referenceUrl?: string | null;
  orderIndex?: number | null;
  isAdminEdited?: boolean;
}

export interface SkillProgressSummary {
  totalNodes: number;
  completedNodes: number;
  progressPercent: number;
}

export interface SkillTrackSummary {
  track: string;
  totalNodes: number;
  completedNodes: number;
  progressPercent: number;
  nodes: SkillTreeNode[];
}

export interface SkillTreeResponse {
  summary: SkillProgressSummary;
  tracks: SkillTrackSummary[];
}

export interface UpdateSkillProgressResponse {
  nodeId: string;
  completed: boolean;
  updatedAt: string;
  summary: SkillProgressSummary;
}
