"use client";

import { memo, type CSSProperties } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code2,
  FolderOpen,
  FolderTree,
  Layers,
} from "lucide-react";
import { SKILL_TREE_COPY } from "@/constants/copy";
import type { SkillTrackSummary, SkillTreeNode } from "@/types/skills";
import { cn } from "@/utils/cn";
import {
  buildProgrammingLanguageGroups,
  getColorBadgeClasses,
  type LanguageGroup,
  type PillarFilter,
} from "./skill-tree-utils";

export interface SkillTreeViewProps {
  tracks: readonly SkillTrackSummary[];
  pillar: PillarFilter;
  search: string;
  hasActiveFilters: boolean;
  expandedIds: ReadonlySet<string>;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (node: SkillTreeNode) => void;
}

const KnowledgeNodeRow = memo(function KnowledgeNodeRow({
  node,
  depth,
  expandedIds,
  onToggleExpand,
  onSelectNode,
}: {
  node: SkillTreeNode;
  depth: number;
  expandedIds: ReadonlySet<string>;
  onToggleExpand: (nodeId: string) => void;
  onSelectNode: (node: SkillTreeNode) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);

  return (
    <div className="space-y-1.5">
      <div
        className="workbench-card-interactive group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
        style={{ marginLeft: `${Math.min(depth, 5) * 20}px` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(node.id)}
              aria-label={
                isExpanded
                  ? `Thu gọn ${node.title}`
                  : `Mở rộng ${node.title}`
              }
              aria-expanded={isExpanded}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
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
              className="flex h-8 w-8 shrink-0 items-center justify-center text-zinc-400"
            >
              <BookOpen className="h-4 w-4" />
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
            {node.summary ? (
              <p className="mt-0.5 line-clamp-1 text-xs text-zinc-600 dark:text-zinc-400">
                {node.summary}
              </p>
            ) : (
              <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {node.category} · {node.slug}
              </p>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectNode(node)}
          className="min-h-9 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {SKILL_TREE_COPY.readLessonLabel}
        </button>
      </div>

      {hasChildren && isExpanded ? (
        <div className="space-y-1.5">
          {node.children.map((child) => (
            <KnowledgeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
});

const LessonRow = memo(function LessonRow({
  lesson,
  onSelectNode,
}: {
  lesson: SkillTreeNode;
  onSelectNode: (node: SkillTreeNode) => void;
}) {
  const orderLabel =
    lesson.orderIndex && lesson.orderIndex > 0
      ? String(lesson.orderIndex).padStart(2, "0")
      : String(lesson.sortOrder % 1000 || 1).padStart(2, "0");

  return (
    <div className="workbench-card-interactive group flex flex-col gap-2.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 transition-colors hover:border-zinc-300 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700">
      <button
        type="button"
        onClick={() => onSelectNode(lesson)}
        className="flex min-w-0 flex-1 items-start gap-3 text-left focus:outline-none"
      >
        <span className="mt-0.5 inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 px-1.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {orderLabel}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-zinc-900 group-hover:underline dark:text-zinc-100">
              {lesson.title}
            </span>
            {lesson.referenceUrl ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Code2 className="h-3 w-3" />
                {SKILL_TREE_COPY.hasSampleCodeBadge}
              </span>
            ) : null}
          </div>
          {lesson.summary ? (
            <p className="line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
              {lesson.summary}
            </p>
          ) : null}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectNode(lesson)}
        className="min-h-9 shrink-0 self-start rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 sm:self-center dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        {SKILL_TREE_COPY.readLessonLabel}
      </button>
    </div>
  );
});

const LanguageGroupSection = memo(function LanguageGroupSection({
  group,
  expandedIds,
  onToggleExpand,
  onSelectNode,
}: {
  group: LanguageGroup;
  expandedIds: ReadonlySet<string>;
  onToggleExpand: (id: string) => void;
  onSelectNode: (node: SkillTreeNode) => void;
}) {
  const isEmpty = group.lessonCount === 0;
  const isLangExpanded = !isEmpty && expandedIds.has(group.key);

  return (
    <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <button
        type="button"
        disabled={isEmpty}
        aria-expanded={isEmpty ? false : isLangExpanded}
        onClick={() => onToggleExpand(group.key)}
        className={cn(
          "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors",
          isEmpty
            ? "cursor-not-allowed opacity-70"
            : "hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            {isEmpty ? (
              <ChevronRight className="h-4 w-4 opacity-40" />
            ) : isLangExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
          <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
            {group.language}
          </span>
          {isEmpty ? (
            <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
              {SKILL_TREE_COPY.updatingBadgeLabel}
            </span>
          ) : (
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              {group.lessonCount} bài học
            </span>
          )}
        </div>
      </button>

      {isLangExpanded ? (
        <div className="space-y-3 border-t border-zinc-200 bg-zinc-50/50 p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900/20">
          {group.levels.map((levelGroup) => {
            const isLevelExpanded = expandedIds.has(levelGroup.key);
            return (
              <div
                key={levelGroup.key}
                className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
              >
                <button
                  type="button"
                  aria-expanded={isLevelExpanded}
                  onClick={() => onToggleExpand(levelGroup.key)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  <div className="flex items-center gap-2">
                    {isLevelExpanded ? (
                      <ChevronDown className="h-4 w-4 text-zinc-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-zinc-500" />
                    )}
                    <Layers className="h-3.5 w-3.5 text-zinc-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                      {levelGroup.level}
                    </span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {levelGroup.lessonCount} bài học
                    </span>
                  </div>
                </button>

                {isLevelExpanded ? (
                  <div className="space-y-2.5 border-t border-zinc-200 p-3 dark:border-zinc-800">
                    {levelGroup.topics.map((topicGroup) => {
                      const isTopicExpanded = expandedIds.has(topicGroup.key);
                      return (
                        <div key={topicGroup.key} className="space-y-2">
                          <button
                            type="button"
                            aria-expanded={isTopicExpanded}
                            onClick={() => onToggleExpand(topicGroup.key)}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-900"
                          >
                            {isTopicExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                            )}
                            <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {topicGroup.topic}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              ({topicGroup.lessons.length} bài)
                            </span>
                          </button>

                          {isTopicExpanded ? (
                            <div className="space-y-2 pl-4 sm:pl-6">
                              {topicGroup.lessons.map((lesson) => (
                                <LessonRow
                                  key={lesson.id}
                                  lesson={lesson}
                                  onSelectNode={onSelectNode}
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
});

export function SkillTreeView({
  tracks,
  pillar,
  search,
  hasActiveFilters,
  expandedIds,
  onToggleExpand,
  onSelectNode,
}: SkillTreeViewProps) {
  const knowledgeTrack = tracks.find((t) => t.track === "Knowledge");
  const progLangTrack = tracks.find((t) => t.track === "Programming_Language");

  const showKnowledge =
    (pillar === "ALL" || pillar === "Knowledge") &&
    (!hasActiveFilters || (knowledgeTrack?.nodes.length ?? 0) > 0);
  const showProgLang =
    (pillar === "ALL" || pillar === "Programming_Language") &&
    (!hasActiveFilters || (progLangTrack?.nodes.length ?? 0) > 0);

  const knowledgeCategories = new Map<string, SkillTreeNode[]>();
  for (const node of knowledgeTrack?.nodes ?? []) {
    const cat = node.category || "Chung";
    const list = knowledgeCategories.get(cat);
    if (list) list.push(node);
    else knowledgeCategories.set(cat, [node]);
  }

  const languageGroups = buildProgrammingLanguageGroups(
    progLangTrack?.nodes ?? [],
    search
  );

  return (
    <div className="space-y-6">
      {showProgLang ? (
        <section
          aria-label="Trụ cột Programming_Language"
          data-skill-track="Programming_Language"
          style={{ "--stagger-index": 0 } as CSSProperties}
          className="workbench-stagger space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Programming Language
              </h2>
              <span className="rounded-full bg-zinc-200/80 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {progLangTrack?.totalNodes ?? 0} bài học
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {languageGroups.map((group) => (
              <LanguageGroupSection
                key={group.key}
                group={group}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                onSelectNode={onSelectNode}
              />
            ))}
          </div>
        </section>
      ) : null}

      {showKnowledge ? (
        <section
          aria-label="Trụ cột Knowledge"
          data-skill-track="Knowledge"
          style={{ "--stagger-index": 1 } as CSSProperties}
          className="workbench-stagger space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Knowledge
              </h2>
              <span className="rounded-full bg-zinc-200/80 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {knowledgeTrack?.totalNodes ?? 0} tài liệu
              </span>
            </div>
          </div>

          {!knowledgeTrack || knowledgeTrack.nodes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white/70 p-6 text-center text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
              {SKILL_TREE_COPY.knowledgeEmptyTitle}
            </div>
          ) : (
            <div className="space-y-5">
              {Array.from(knowledgeCategories.entries()).map(
                ([category, nodes]) => (
                  <div key={category} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {category}
                    </h3>
                    <div className="space-y-2">
                      {nodes.map((node) => (
                        <KnowledgeNodeRow
                          key={node.id}
                          node={node}
                          depth={0}
                          expandedIds={expandedIds}
                          onToggleExpand={onToggleExpand}
                          onSelectNode={onSelectNode}
                        />
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
