"use client";

import { memo, type CSSProperties } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FolderTree,
  LogIn,
} from "lucide-react";
import type { SkillTrackSummary, SkillTreeNode } from "@/types/skills";
import { cn } from "@/utils/cn";
import { getColorBadgeClasses } from "./skill-tree-utils";

export interface SkillTreeViewProps {
  tracks: readonly SkillTrackSummary[];
  expandedIds: ReadonlySet<string>;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (node: SkillTreeNode) => void;
  onToggleComplete: (node: SkillTreeNode) => void;
  pendingNodeIds: ReadonlySet<string>;
  isAuthenticated: boolean;
  onLogin: () => void;
}

interface SkillTreeNodeRowProps {
  node: SkillTreeNode;
  depth: number;
  expandedIds: ReadonlySet<string>;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (node: SkillTreeNode) => void;
  onToggleComplete: (node: SkillTreeNode) => void;
  pendingNodeIds: ReadonlySet<string>;
  isAuthenticated: boolean;
  onLogin: () => void;
}

const SkillTreeNodeRow = memo(function SkillTreeNodeRow({
  node,
  depth,
  expandedIds,
  onToggleExpand,
  onSelectNode,
  onToggleComplete,
  pendingNodeIds,
  isAuthenticated,
  onLogin,
}: SkillTreeNodeRowProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isPending = pendingNodeIds.has(node.id);

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "workbench-card-interactive group flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5",
          node.completed
            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20"
            : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
        )}
        style={{ marginLeft: `${Math.min(depth, 5) * 20}px` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(node.id)}
              aria-label={isExpanded ? `Thu gọn ${node.title}` : `Mở rộng ${node.title}`}
              aria-expanded={isExpanded}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center text-zinc-400"
            >
              <BookOpen className="h-3.5 w-3.5" />
            </span>
          )}

          <button
            type="button"
            onClick={() => onSelectNode(node)}
            className="min-w-0 flex-1 text-left focus:outline-none"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-zinc-900 group-hover:underline dark:text-zinc-100">
                {node.title}
              </span>
              {node.byColor ? (
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    getColorBadgeClasses(node.byColor)
                  )}
                >
                  {node.byColor}
                </span>
              ) : null}
              {hasChildren ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <FolderTree className="h-3 w-3" />
                  {node.children.length} nhánh con
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {node.category} · {node.slug}
            </p>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectNode(node)}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            Đọc bài
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onToggleComplete(node)}
              aria-pressed={node.completed}
              aria-label={
                node.completed
                  ? `Bỏ đánh dấu hoàn thành ${node.title}`
                  : `Đánh dấu hoàn thành ${node.title}`
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                node.completed
                  ? "border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              )}
            >
              {node.completed ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Đã học</span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Đánh dấu</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              aria-label={`Đăng nhập để đánh dấu ${node.title}`}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              <LogIn className="h-3 w-3" />
              <span>Đăng nhập để lưu</span>
            </button>
          )}
        </div>
      </div>

      {hasChildren && isExpanded ? (
        <div className="space-y-1.5">
          {node.children.map((child) => (
            <SkillTreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelectNode={onSelectNode}
              onToggleComplete={onToggleComplete}
              pendingNodeIds={pendingNodeIds}
              isAuthenticated={isAuthenticated}
              onLogin={onLogin}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
});

export function SkillTreeView({
  tracks,
  expandedIds,
  onToggleExpand,
  onSelectNode,
  onToggleComplete,
  pendingNodeIds,
  isAuthenticated,
  onLogin,
}: SkillTreeViewProps) {
  return (
    <div className="space-y-6">
      {tracks.map((track, trackIdx) => {
        const categoriesMap = new Map<string, SkillTreeNode[]>();
        for (const node of track.nodes) {
          const cat = node.category || "Chung";
          const list = categoriesMap.get(cat);
          if (list) {
            list.push(node);
          } else {
            categoriesMap.set(cat, [node]);
          }
        }

        return (
          <section
            key={track.track}
            aria-label={`Trụ cột ${track.track}`}
            style={{ "--stagger-index": trackIdx } as CSSProperties}
            className="workbench-stagger space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/30"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  {track.track}
                </h2>
                <span className="rounded-full bg-zinc-200/80 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {track.totalNodes} nodes
                </span>
              </div>
              {isAuthenticated ? (
                <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                  {track.completedNodes}/{track.totalNodes} ({track.progressPercent}%)
                </span>
              ) : null}
            </div>

            <div className="space-y-5">
              {Array.from(categoriesMap.entries()).map(([category, nodes]) => (
                <div key={category} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    {category}
                  </h3>
                  <div className="space-y-2">
                    {nodes.map((node) => (
                      <SkillTreeNodeRow
                        key={node.id}
                        node={node}
                        depth={0}
                        expandedIds={expandedIds}
                        onToggleExpand={onToggleExpand}
                        onSelectNode={onSelectNode}
                        onToggleComplete={onToggleComplete}
                        pendingNodeIds={pendingNodeIds}
                        isAuthenticated={isAuthenticated}
                        onLogin={onLogin}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
