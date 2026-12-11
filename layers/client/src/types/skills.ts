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
  completed?: boolean;
  updatedAt?: string | null;
}

export interface TechStackItem {
  id: string;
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
  architectureOverview?: string | null;
  whenToUse?: string | null;
  whenToAvoid?: string | null;
  detailNotes?: string | null;
  sourceType?: string;
  isAdminEdited?: boolean;
  status: string;
  isActive: boolean;
}

export interface PaginatedStacksResult {
  items: TechStackItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
