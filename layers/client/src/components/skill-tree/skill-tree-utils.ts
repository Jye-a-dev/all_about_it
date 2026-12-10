import type {
  SkillNodeDetail,
  SkillProgressSummary,
  SkillTrackSummary,
  SkillTreeNode,
  SkillTreeResponse,
  TechStackItem,
} from "@/types/skills";

export type PillarFilter = "ALL" | "Knowledge" | "Programming_Language";

export interface ColorBucket {
  color: string;
  count: number;
}

export interface SkillFilterCriteria {
  pillar: PillarFilter;
  byColor: string | null;
  search: string;
}

const COLOR_BADGE_MAP: Record<string, string> = {
  blue: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  emerald:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  green:
    "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950/60 dark:text-green-300",
  amber:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  yellow:
    "border-yellow-200 bg-yellow-50 text-yellow-800 dark:border-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-300",
  orange:
    "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
  red: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  rose: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  cyan: "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300",
  teal: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
  indigo:
    "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  violet:
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  purple:
    "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
};

export function getColorBadgeClasses(byColor: string | null): string {
  if (!byColor) {
    return "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  }
  const key = byColor.trim().toLowerCase();
  return (
    COLOR_BADGE_MAP[key] ??
    "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
  );
}

export function flattenNodes(nodes: readonly SkillTreeNode[]): SkillTreeNode[] {
  const result: SkillTreeNode[] = [];
  const stack = [...nodes];
  while (stack.length > 0) {
    const current = stack.shift();
    if (!current) continue;
    result.push(current);
    if (current.children.length > 0) {
      stack.unshift(...current.children);
    }
  }
  return result;
}

export function collectAllNodeIds(tracks: readonly SkillTrackSummary[]): string[] {
  const ids: string[] = [];
  for (const track of tracks) {
    for (const node of flattenNodes(track.nodes)) {
      ids.push(node.id);
    }
  }
  return ids;
}

export function extractColorBuckets(
  tracks: readonly SkillTrackSummary[],
  pillar: PillarFilter
): ColorBucket[] {
  const counts = new Map<string, number>();
  for (const track of tracks) {
    if (pillar !== "ALL" && track.track.toLowerCase() !== pillar.toLowerCase()) {
      continue;
    }
    for (const node of flattenNodes(track.nodes)) {
      const color = node.byColor?.trim();
      if (!color) continue;
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([color, count]) => ({ color, count }))
    .sort((a, b) => b.count - a.count || a.color.localeCompare(b.color));
}

function matchesNode(
  node: SkillTreeNode,
  byColor: string | null,
  searchTerm: string
): boolean {
  const colorMatches =
    !byColor ||
    (node.byColor?.trim().toLowerCase() ?? "") === byColor.trim().toLowerCase();
  if (!colorMatches) {
    return false;
  }

  if (!searchTerm) {
    return true;
  }

  const haystack = `${node.title} ${node.category} ${node.slug}`.toLowerCase();
  return haystack.includes(searchTerm);
}

function filterNodeRecursive(
  node: SkillTreeNode,
  byColor: string | null,
  searchTerm: string
): SkillTreeNode | null {
  const filteredChildren: SkillTreeNode[] = [];
  for (const child of node.children) {
    const matchedChild = filterNodeRecursive(child, byColor, searchTerm);
    if (matchedChild) {
      filteredChildren.push(matchedChild);
    }
  }

  if (matchesNode(node, byColor, searchTerm) || filteredChildren.length > 0) {
    return {
      ...node,
      children: filteredChildren,
    };
  }
  return null;
}

export function computeSummary(
  totalNodes: number,
  completedNodes: number
): SkillProgressSummary {
  const progressPercent =
    totalNodes > 0
      ? Math.round((completedNodes / totalNodes) * 10_000) / 100
      : 0;
  return { totalNodes, completedNodes, progressPercent };
}

export function filterSkillTracks(
  tracks: readonly SkillTrackSummary[],
  criteria: SkillFilterCriteria
): SkillTrackSummary[] {
  const searchTerm = criteria.search.trim().toLowerCase();
  const filteredTracks: SkillTrackSummary[] = [];

  for (const track of tracks) {
    if (
      criteria.pillar !== "ALL" &&
      track.track.toLowerCase() !== criteria.pillar.toLowerCase()
    ) {
      continue;
    }

    const filteredNodes: SkillTreeNode[] = [];
    for (const root of track.nodes) {
      const matched = filterNodeRecursive(root, criteria.byColor, searchTerm);
      if (matched) {
        filteredNodes.push(matched);
      }
    }

    if (filteredNodes.length > 0) {
      const flat = flattenNodes(filteredNodes);
      const completed = flat.filter((n) => n.completed).length;
      const summary = computeSummary(flat.length, completed);
      filteredTracks.push({
        track: track.track,
        ...summary,
        nodes: filteredNodes,
      });
    }
  }

  return filteredTracks;
}

function updateNodeCompletionRecursive(
  nodes: readonly SkillTreeNode[],
  nodeId: string,
  completed: boolean,
  updatedAt: string
): { nodes: SkillTreeNode[]; changed: boolean } {
  let changed = false;
  const nextNodes = nodes.map((node) => {
    let nextChildResult = { nodes: node.children, changed: false };
    if (node.children.length > 0) {
      nextChildResult = updateNodeCompletionRecursive(
        node.children,
        nodeId,
        completed,
        updatedAt
      );
    }

    const isTarget = node.id === nodeId;
    if (isTarget || nextChildResult.changed) {
      changed = true;
      return {
        ...node,
        completed: isTarget ? completed : node.completed,
        updatedAt: isTarget ? updatedAt : node.updatedAt,
        children: nextChildResult.nodes,
      };
    }

    return node;
  });

  return { nodes: nextNodes, changed };
}

export function applyOptimisticProgress(
  tree: SkillTreeResponse,
  nodeId: string,
  completed: boolean
): SkillTreeResponse {
  const now = new Date().toISOString();
  let totalNodes = 0;
  let completedNodes = 0;

  const nextTracks = tree.tracks.map((track) => {
    const updated = updateNodeCompletionRecursive(
      track.nodes,
      nodeId,
      completed,
      now
    );
    const flat = flattenNodes(updated.nodes);
    const trackCompleted = flat.filter((n) => n.completed).length;
    totalNodes += flat.length;
    completedNodes += trackCompleted;

    const summary = computeSummary(flat.length, trackCompleted);
    return {
      track: track.track,
      ...summary,
      nodes: updated.nodes,
    };
  });

  return {
    summary: computeSummary(totalNodes, completedNodes),
    tracks: nextTracks,
  };
}

export function matchRelatedStacks(
  node: Pick<SkillNodeDetail, "byColor" | "category" | "title" | "slug" | "pillar">,
  stacks: readonly TechStackItem[]
): TechStackItem[] {
  const nodeColor = node.byColor?.trim().toLowerCase() || "";
  const keywords = new Set(
    `${node.title} ${node.category} ${node.slug}`
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((token) => token.length >= 2)
  );

  const scored: Array<{ stack: TechStackItem; score: number }> = [];

  for (const stack of stacks) {
    if (!stack.isActive) continue;
    let score = 0;

    const stackColor = stack.byColor?.trim().toLowerCase() || "";
    if (nodeColor && stackColor && nodeColor === stackColor) {
      score += 10;
    }

    const lang = stack.language?.trim().toLowerCase() || "";
    if (lang && keywords.has(lang)) {
      score += 8;
    }

    const nameTokens = stack.name
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((t) => t.length >= 2);
    for (const token of nameTokens) {
      if (keywords.has(token)) {
        score += 4;
      }
    }

    if (score > 0) {
      scored.push({ stack, score: score * 100 + stack.ratingScore });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((entry) => entry.stack);
}
