"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { AlertCircle, BookOpen, RefreshCw } from "lucide-react";
import { Can } from "@/components/auth";
import { SkillTreeToolbar } from "@/components/skill-tree/skill-tree-toolbar";
import {
  applyOptimisticProgress,
  collectAllNodeIds,
  extractColorBuckets,
  filterSkillTracks,
  type PillarFilter,
} from "@/components/skill-tree/skill-tree-utils";
import { SkillTreeView } from "@/components/skill-tree/skill-tree-view";
import { Button } from "@/components/ui/button";
import { SKILL_TREE_COPY } from "@/constants/copy";
import { fetchSkillTree, updateSkillProgress } from "@/lib/skills-api";
import { useAuth } from "@/providers/auth-provider";
import type { SkillTreeNode, SkillTreeResponse } from "@/types/skills";

const SkillNodeDrawer = dynamic(() =>
  import("@/components/skill-tree/skill-node-drawer").then(
    (mod) => mod.SkillNodeDrawer
  )
);

export default function SkillTreePage() {
  const { isAuthenticated, openAuthModal } = useAuth();
  const handlePromptLogin = useCallback(
    () => openAuthModal("/learn/skill-tree"),
    [openAuthModal]
  );

  const [treeData, setTreeData] = useState<SkillTreeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progressError, setProgressError] = useState<string | null>(null);

  const [pillar, setPillar] = useState<PillarFilter>("ALL");
  const [byColor, setByColor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [pendingNodeIds, setPendingNodeIds] = useState<Set<string>>(new Set());

  const loadTree = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSkillTree();
      setTreeData(data);
      const allIds = collectAllNodeIds(data.tracks);
      setExpandedIds(new Set(allIds));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Không thể tải dữ liệu Skill Tree từ Core API."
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
            : "Không thể tải dữ liệu Skill Tree từ Core API."
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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

  const handleToggleComplete = useCallback(
    async (node: SkillTreeNode) => {
      if (!isAuthenticated) {
        handlePromptLogin();
        return;
      }
      if (!treeData) return;

      const previousTree = treeData;
      const nextCompleted = !node.completed;

      setProgressError(null);
      setTreeData(applyOptimisticProgress(previousTree, node.id, nextCompleted));
      setPendingNodeIds((prev) => {
        const next = new Set(prev);
        next.add(node.id);
        return next;
      });

      try {
        await updateSkillProgress(node.id, nextCompleted);
      } catch (error) {
        setTreeData(previousTree);
        setProgressError(
          error instanceof Error
            ? `Không thể cập nhật "${node.title}": ${error.message}`
            : `Không thể cập nhật tiến độ cho "${node.title}".`
        );
      } finally {
        setPendingNodeIds((prev) => {
          const next = new Set(prev);
          next.delete(node.id);
          return next;
        });
      }
    },
    [isAuthenticated, handlePromptLogin, treeData]
  );

  const summary = treeData?.summary ?? {
    totalNodes: 0,
    completedNodes: 0,
    progressPercent: 0,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="workbench-reveal space-y-2">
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
        summary={summary}
        isAuthenticated={isAuthenticated}
        onLogin={handlePromptLogin}
      />

      <Can
        permission="skills:progress"
        fallback={
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <span>{SKILL_TREE_COPY.guestStatusBanner}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePromptLogin}
              className="min-h-[44px]"
            >
              {SKILL_TREE_COPY.signInButton}
            </Button>
          </div>
        }
      >
        <div className="rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {SKILL_TREE_COPY.memberStatusPrefix} (
          <code className="font-mono">skills:progress</code>).
        </div>
      </Can>

      {progressError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{progressError}</span>
          </div>
          <button
            type="button"
            onClick={() => setProgressError(null)}
            className="font-semibold underline"
          >
            Đóng
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div
          aria-label={SKILL_TREE_COPY.loadingAriaLabel}
          className="space-y-3"
        >
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-16 w-full animate-pulse rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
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
              className="min-h-[44px] gap-1.5 self-start"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{SKILL_TREE_COPY.retryLabel}</span>
            </Button>
          </div>
        </div>
      ) : !treeData || treeData.tracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {SKILL_TREE_COPY.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {SKILL_TREE_COPY.emptyDescriptionPrefix}
            <code className="font-mono">POST /api/v1/admin/sync</code>
            {SKILL_TREE_COPY.emptyDescriptionSuffix}
          </p>
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {SKILL_TREE_COPY.filteredEmptyTitle}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setPillar("ALL");
              setByColor(null);
              setSearch("");
            }}
            className="mt-3 min-h-[44px]"
          >
            {SKILL_TREE_COPY.clearFiltersLabel}
          </Button>
        </div>
      ) : (
        <SkillTreeView
          tracks={filteredTracks}
          expandedIds={expandedIds}
          onToggleExpand={handleToggleExpand}
          onSelectNode={handleSelectNode}
          onToggleComplete={handleToggleComplete}
          pendingNodeIds={pendingNodeIds}
          isAuthenticated={isAuthenticated}
          onLogin={handlePromptLogin}
        />
      )}

      {selectedNode ? (
        <SkillNodeDrawer
          node={selectedNode}
          onClose={handleCloseDrawer}
          onToggleComplete={handleToggleComplete}
          isPendingProgress={pendingNodeIds.has(selectedNode.id)}
          isAuthenticated={isAuthenticated}
          onLogin={handlePromptLogin}
        />
      ) : null}
    </div>
  );
}
