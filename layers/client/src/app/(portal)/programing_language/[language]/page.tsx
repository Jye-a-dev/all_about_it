"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  Code2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Can } from "@/components/auth";
import { SkillNodeAdminModal } from "@/components/skill-tree/skill-node-admin-modal";
import {
  buildProgrammingLanguageGroups,
  PROGRAMMING_LANGUAGE_LEVELS,
  resolveLanguageFromSlug,
} from "@/components/skill-tree/skill-tree-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SKILL_TREE_COPY } from "@/constants/copy";
import { deleteAdminSkillNode, fetchSkillTree } from "@/lib/skills-api";
import type { SkillTreeNode, SkillTreeResponse } from "@/types/skills";
import { cn } from "@/utils/cn";

const SkillNodeDrawer = dynamic(() =>
  import("@/components/skill-tree/skill-node-drawer").then(
    (mod) => mod.SkillNodeDrawer
  )
);

export default function LanguageDetailPage() {
  const params = useParams<{ language: string }>();
  const languageSlug = params?.language ?? "";

  const [treeData, setTreeData] = useState<SkillTreeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedLevel, setSelectedLevel] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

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
      const data = await fetchSkillTree("Programming_Language");
      setTreeData(data);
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
    fetchSkillTree("Programming_Language")
      .then((data) => {
        if (!active) return;
        setTreeData(data);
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

  const allNodes = useMemo(() => {
    const track = treeData?.tracks.find(
      (t) => t.track === "Programming_Language"
    );
    return track?.nodes ?? [];
  }, [treeData]);

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const n of allNodes) {
      if (n.category) set.add(n.category);
    }
    return Array.from(set);
  }, [allNodes]);

  const resolvedLanguage = useMemo(
    () => resolveLanguageFromSlug(languageSlug, availableLanguages),
    [languageSlug, availableLanguages]
  );

  const languageGroup = useMemo(() => {
    const langNodes = allNodes.filter(
      (n) => n.category.toLowerCase() === resolvedLanguage.toLowerCase()
    );
    const groups = buildProgrammingLanguageGroups(langNodes);
    return (
      groups.find(
        (g) => g.language.toLowerCase() === resolvedLanguage.toLowerCase()
      ) ?? {
        key: `lang:${resolvedLanguage}`,
        language: resolvedLanguage,
        lessonCount: 0,
        levels: [],
      }
    );
  }, [allNodes, resolvedLanguage]);

  const filteredLevels = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return languageGroup.levels
      .filter(
        (lvl) =>
          selectedLevel === "ALL" ||
          lvl.level.toLowerCase() === selectedLevel.toLowerCase()
      )
      .map((lvl) => ({
        ...lvl,
        topics: lvl.topics
          .map((topic) => ({
            ...topic,
            lessons: topic.lessons.filter((lesson) => {
              if (!q) return true;
              const haystack = `${lesson.title} ${lesson.topic ?? ""} ${lesson.summary ?? ""}`.toLowerCase();
              return haystack.includes(q);
            }),
          }))
          .filter((topic) => topic.lessons.length > 0),
      }))
      .filter((lvl) => lvl.topics.length > 0);
  }, [languageGroup, selectedLevel, deferredSearch]);

  const selectedNode = useMemo<SkillTreeNode | null>(() => {
    if (!selectedNodeId) return null;
    return allNodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [allNodes, selectedNodeId]);

  const handleQuickDelete = async (lesson: SkillTreeNode) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Xóa bài học "${lesson.title}"?`)
    ) {
      return;
    }
    try {
      await deleteAdminSkillNode(lesson.id);
      if (selectedNodeId === lesson.id) {
        setSelectedNodeId(null);
      }
      await loadTree();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Không thể xóa bài học."
      );
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400"
      >
        <Link
          href="/programing_language"
          className="font-medium hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
        >
          Ngôn ngữ lập trình
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
          {resolvedLanguage}
        </span>
      </nav>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <Code2 className="h-3.5 w-3.5" />
            <span>Lộ trình {resolvedLanguage}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            {resolvedLanguage}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {languageGroup.lessonCount} bài học được phân nhóm theo cấp độ và chủ đề.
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
            <span>Thêm bài học</span>
          </Button>
        </Can>
      </header>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div
          role="tablist"
          aria-label="Lọc theo cấp độ"
          className="flex flex-wrap gap-1.5"
        >
          {["ALL", ...PROGRAMMING_LANGUAGE_LEVELS].map((lvl) => {
            const active = selectedLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedLevel(lvl)}
                className={cn(
                  "min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                )}
              >
                {lvl === "ALL" ? "Tất cả" : lvl}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-zinc-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Tìm bài học ${resolvedLanguage}...`}
            aria-label={`Tìm bài học ${resolvedLanguage}`}
            className="min-h-11 pl-9"
          />
        </div>
      </section>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadTree()}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </Button>
          </div>
        </div>
      ) : filteredLevels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Chưa có bài học nào cho {resolvedLanguage}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            Admin có thể thêm bài học trực tiếp hoặc đồng bộ từ Google Drive.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredLevels.map((lvl) => (
            <section
              key={lvl.key}
              className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h2 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                  {lvl.level}
                </h2>
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {lvl.lessonCount} bài học
                </span>
              </div>

              <div className="space-y-4">
                {lvl.topics.map((topicGroup) => (
                  <div key={topicGroup.key} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {topicGroup.topic}
                    </h3>
                    <div className="space-y-2">
                      {topicGroup.lessons.map((lesson) => {
                        const orderLabel =
                          lesson.orderIndex && lesson.orderIndex > 0
                            ? String(lesson.orderIndex).padStart(2, "0")
                            : "01";
                        return (
                          <div
                            key={lesson.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-zinc-700"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(lesson.id)}
                              className="min-w-0 flex-1 text-left focus:outline-none"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                                  {orderLabel}
                                </span>
                                <span className="truncate text-sm font-semibold text-zinc-900 hover:underline dark:text-zinc-100">
                                  {lesson.title}
                                </span>
                              </div>
                              {lesson.summary ? (
                                <p className="mt-1 line-clamp-1 text-xs text-zinc-600 dark:text-zinc-400">
                                  {lesson.summary}
                                </p>
                              ) : null}
                            </button>

                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedNodeId(lesson.id)}
                                className="min-h-9 gap-1.5"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>Chi tiết</span>
                              </Button>

                              <Can permission="admin:access">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  aria-label={`Sửa ${lesson.title}`}
                                  onClick={() =>
                                    setAdminModalState({
                                      open: true,
                                      mode: "edit",
                                      node: lesson,
                                    })
                                  }
                                  className="min-h-9 px-2.5"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  aria-label={`Xóa ${lesson.title}`}
                                  onClick={() => void handleQuickDelete(lesson)}
                                  className="min-h-9 border-red-200 px-2.5 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </Can>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {selectedNode ? (
        <SkillNodeDrawer
          node={selectedNode}
          onClose={() => setSelectedNodeId(null)}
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
          defaultLanguage={resolvedLanguage}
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
