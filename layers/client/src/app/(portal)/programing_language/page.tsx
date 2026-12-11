"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Code2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Can } from "@/components/auth";
import { SkillNodeAdminModal } from "@/components/skill-tree/skill-node-admin-modal";
import { SkillTreeToolbar } from "@/components/skill-tree/skill-tree-toolbar";
import {
  buildProgrammingLanguageGroups,
  collectAllNodeIds,
  extractColorBuckets,
  filterSkillTracks,
  languageToSlug,
  type PillarFilter,
} from "@/components/skill-tree/skill-tree-utils";
import { SkillTreeView } from "@/components/skill-tree/skill-tree-view";
import { Button } from "@/components/ui/button";
import { SKILL_TREE_COPY } from "@/constants/copy";
import { useWorkbenchStagger } from "@/lib/motion";
import { fetchSkillTree } from "@/lib/skills-api";
import type { SkillTreeNode, SkillTreeResponse } from "@/types/skills";

const SkillNodeDrawer = dynamic(() =>
  import("@/components/skill-tree/skill-node-drawer").then(
    (mod) => mod.SkillNodeDrawer
  )
);

export default function ProgramingLanguagePage() {
  const containerRef = useRef<HTMLDivElement>(null);

  const [treeData, setTreeData] = useState<SkillTreeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pillar, setPillar] = useState<PillarFilter>("ALL");
  const [byColor, setByColor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [adminModalState, setAdminModalState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    node?: SkillTreeNode | null;
  }>({ open: false, mode: "create", node: null });

  const loadTree = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSkillTree();
      setTreeData(data);
      setExpandedIds(new Set(collectAllNodeIds(data.tracks)));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : SKILL_TREE_COPY.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchSkillTree()
      .then((data) => {
        if (!active) return;
        setTreeData(data);
        setExpandedIds(new Set(collectAllNodeIds(data.tracks)));
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : SKILL_TREE_COPY.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const languageGroups = useMemo(() => {
    const progTrack = treeData?.tracks.find(
      (t) => t.track === "Programming_Language"
    );
    return buildProgrammingLanguageGroups(
      progTrack?.nodes ?? [],
      deferredSearch
    );
  }, [treeData, deferredSearch]);

  const colorBuckets = useMemo(() => {
    if (!treeData) return [];
    return extractColorBuckets(treeData.tracks, pillar);
  }, [treeData, pillar]);

  const filteredTracks = useMemo(() => {
    if (!treeData) return [];
    return filterSkillTracks(treeData.tracks, {
      pillar,
      byColor,
      search: deferredSearch,
    });
  }, [treeData, pillar, byColor, deferredSearch]);

  const hasActiveFilters = Boolean(byColor || deferredSearch.trim().length > 0);

  useWorkbenchStagger(containerRef, "[data-skill-track]", [
    pillar,
    byColor,
    isLoading,
    filteredTracks.length,
  ]);

  const selectedNode = useMemo<SkillTreeNode | null>(() => {
    if (!treeData || !selectedNodeId) return null;
    const queue: SkillTreeNode[] = [];
    for (const track of treeData.tracks) {
      queue.push(...track.nodes);
    }
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      if (current.id === selectedNodeId) return current;
      if (current.children.length > 0) {
        queue.push(...current.children);
      }
    }
    return null;
  }, [treeData, selectedNodeId]);

  const handleToggleExpand = useCallback((nodeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    if (!treeData) return;
    setExpandedIds(new Set(collectAllNodeIds(treeData.tracks)));
  }, [treeData]);

  const handleCollapseAll = useCallback(() => {
    setExpandedIds(new Set());
  }, []);

  const handleSelectNode = useCallback((node: SkillTreeNode) => {
    setSelectedNodeId(node.id);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const knowledgeTracks = useMemo(
    () => filteredTracks.filter((t) => t.track === "Knowledge"),
    [filteredTracks]
  );

  return (
    <div
      ref={containerRef}
      className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6"
    >
      <header className="workbench-reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <BookOpen className="h-3.5 w-3.5" />
            <span>{SKILL_TREE_COPY.badge}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            {SKILL_TREE_COPY.heading}
          </h1>
          <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
            {SKILL_TREE_COPY.subtitle}
          </p>
        </div>

        <Can permission="admin:access">
          <Button
            type="button"
            onClick={() =>
              setAdminModalState({ open: true, mode: "create", node: null })
            }
            className="min-h-11 shrink-0 gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>+ Thêm ngôn ngữ / bài học</span>
          </Button>
        </Can>
      </header>

      <SkillTreeToolbar
        pillar={pillar}
        onPillarChange={(nextPillar) => {
          setPillar(nextPillar);
          setByColor(null);
        }}
        byColor={byColor}
        onColorChange={setByColor}
        colorBuckets={colorBuckets}
        search={search}
        onSearchChange={setSearch}
        onExpandAll={handleExpandAll}
        onCollapseAll={handleCollapseAll}
      />

      {isLoading ? (
        <div
          aria-label={SKILL_TREE_COPY.loadingAriaLabel}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-36 w-full animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {SKILL_TREE_COPY.loadErrorTitle}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadTree()}
              className="min-h-11 gap-1.5 self-start"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{SKILL_TREE_COPY.retryLabel}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {pillar !== "Knowledge" ? (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                  Ngôn ngữ lập trình
                </h2>
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {languageGroups.length} ngôn ngữ
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {languageGroups.map((lang) => {
                  const topicCount = lang.levels.reduce(
                    (sum, lvl) => sum + lvl.topics.length,
                    0
                  );
                  const langHref = `/programing_language/${languageToSlug(
                    lang.language
                  )}`;
                  return (
                    <div
                      key={lang.key}
                      className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800">
                              <Code2 className="h-4 w-4 text-zinc-800 dark:text-zinc-200" />
                            </span>
                            <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                              {lang.language}
                            </h3>
                          </div>
                          {lang.lessonCount === 0 ? (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                              Đang cập nhật
                            </span>
                          ) : (
                            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {lang.lessonCount} bài học
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          {lang.levels.length} cấp độ · {topicCount} chủ đề
                        </p>
                      </div>

                      <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                        <Link
                          href={langHref}
                          className="inline-flex min-h-10 w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <span>Xem lộ trình &amp; bài học</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {pillar !== "Programming_Language" && knowledgeTracks.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                Kiến thức nền tảng (Knowledge)
              </h2>
              <SkillTreeView
                tracks={knowledgeTracks}
                pillar="Knowledge"
                search={deferredSearch}
                hasActiveFilters={hasActiveFilters}
                expandedIds={expandedIds}
                onToggleExpand={handleToggleExpand}
                onSelectNode={handleSelectNode}
              />
            </section>
          ) : null}
        </div>
      )}

      {selectedNode ? (
        <SkillNodeDrawer
          node={selectedNode}
          onClose={handleCloseDrawer}
          onEditNode={(node) => {
            setSelectedNodeId(null);
            setAdminModalState({ open: true, mode: "edit", node });
          }}
          onDeletedNode={() => {
            void loadTree();
          }}
        />
      ) : null}

      {adminModalState.open ? (
        <SkillNodeAdminModal
          mode={adminModalState.mode}
          initialNode={adminModalState.node}
          onClose={() =>
            setAdminModalState({ open: false, mode: "create", node: null })
          }
          onSaved={() => {
            void loadTree();
          }}
        />
      ) : null}
    </div>
  );
}
