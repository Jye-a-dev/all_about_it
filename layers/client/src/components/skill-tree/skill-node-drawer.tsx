"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Calculator,
  ChevronRight,
  Code2,
  ExternalLink,
  Lightbulb,
  Pencil,
  RefreshCw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Can } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { SKILL_TREE_COPY } from "@/constants/copy";
import {
  deleteAdminSkillNode,
  fetchSkillNodeDetail,
  fetchTechStacks,
} from "@/lib/skills-api";
import type {
  SkillNodeDetail,
  SkillTreeNode,
  TechStackItem,
} from "@/types/skills";
import { cn } from "@/utils/cn";
import { MarkdownRenderer } from "./markdown-renderer";
import { getColorBadgeClasses, matchRelatedStacks } from "./skill-tree-utils";

export interface SkillNodeDrawerProps {
  node: SkillTreeNode | null;
  onClose: () => void;
  onEditNode?: (node: SkillTreeNode) => void;
  onDeletedNode?: (nodeId: string) => void;
}

export function SkillNodeDrawer({
  node,
  onClose,
  onEditNode,
  onDeletedNode,
}: SkillNodeDrawerProps) {
  const [detail, setDetail] = useState<SkillNodeDetail | null>(null);
  const [stacks, setStacks] = useState<TechStackItem[]>([]);
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeKey = node ? `${node.id}:${retryCount}` : null;
  const isLoadingDetail = Boolean(activeKey && resolvedKey !== activeKey);

  useEffect(() => {
    if (!node || !activeKey) return;
    let active = true;

    Promise.all([
      fetchSkillNodeDetail(node.slug || node.id),
      fetchTechStacks({ limit: 100 }).catch(() => ({
        items: [],
        meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
      })),
    ])
      .then(([nodeDetail, stacksRes]) => {
        if (!active) return;
        setDetail(nodeDetail);
        setStacks(stacksRes.items ?? []);
        setDetailError(null);
        setResolvedKey(activeKey);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDetail(null);
        setDetailError(
          error instanceof Error
            ? error.message
            : SKILL_TREE_COPY.drawer.loadErrorFallback
        );
        setResolvedKey(activeKey);
      });

    return () => {
      active = false;
    };
  }, [node, activeKey]);

  const handleRetry = useCallback(() => {
    setRetryCount((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!node) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [node, onClose]);

  const relatedStacks = useMemo(() => {
    if (!node) return [];
    return matchRelatedStacks(detail ?? node, stacks);
  }, [node, detail, stacks]);

  if (!node) {
    return null;
  }

  const activeData = detail ?? node;
  const pillarLabel =
    activeData.pillar === "Programming_Language"
      ? "Programming Language"
      : activeData.pillar;
  const breadcrumbParts = [
    pillarLabel,
    activeData.category,
    activeData.level ?? null,
    activeData.topic ?? null,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  const isStructuredLesson = Boolean(
    activeData.level || activeData.topic || activeData.summary
  );

  const strippedContentMd = (detail?.contentMd ?? "").replace(
    /^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n?/,
    ""
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="skill-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="workbench-drawer-in flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <header className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="min-w-0 space-y-2">
            <nav
              aria-label="Đường dẫn phân cấp"
              className="flex flex-wrap items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400"
            >
              {breadcrumbParts.map((part, idx) => (
                <span key={`${part}-${idx}`} className="inline-flex items-center gap-1">
                  {idx > 0 ? <ChevronRight className="h-3 w-3 shrink-0" /> : null}
                  <span
                    className={cn(
                      idx === 0
                        ? "rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        : "font-medium"
                    )}
                  >
                    {part}
                  </span>
                </span>
              ))}
              {node.byColor ? (
                <span
                  className={cn(
                    "ml-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    getColorBadgeClasses(node.byColor)
                  )}
                >
                  {node.byColor}
                </span>
              ) : null}
            </nav>

            <h2
              id="skill-drawer-title"
              className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {activeData.orderIndex ? `${String(activeData.orderIndex).padStart(2, "0")}. ` : ""}
              {activeData.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={SKILL_TREE_COPY.drawer.closeAriaLabel}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {isLoadingDetail ? (
            <div
              aria-label={SKILL_TREE_COPY.drawer.loadingAriaLabel}
              className="space-y-3"
            >
              <div className="h-6 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-4 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-32 w-full animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ) : detailError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-2">
                  <p className="font-medium">{detailError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRetry}
                    className="gap-1.5"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{SKILL_TREE_COPY.drawer.retryLabel}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : isStructuredLesson ? (
            <div className="space-y-5">
              <section className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  <Target className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3>{SKILL_TREE_COPY.drawer.goalHeading}</h3>
                </div>
                <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {activeData.summary || "Đang cập nhật mục tiêu bài học."}
                </p>
              </section>

              {activeData.practiceNote ? (
                <section className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <Lightbulb className="h-4 w-4" />
                    <h3>{SKILL_TREE_COPY.drawer.practiceHeading}</h3>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {activeData.practiceNote}
                  </p>
                </section>
              ) : null}

              <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  <Code2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <h3>{SKILL_TREE_COPY.drawer.sourceHeading}</h3>
                </div>
                {activeData.referenceUrl ? (
                  <a
                    href={activeData.referenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{SKILL_TREE_COPY.drawer.openGithubLabel}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <p className="text-xs italic text-zinc-500 dark:text-zinc-400">
                    {SKILL_TREE_COPY.drawer.noSourceLabel}
                  </p>
                )}
              </section>
            </div>
          ) : (
            <MarkdownRenderer content={strippedContentMd} />
          )}

          <section
            aria-label="Tech Stack liên quan"
            className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {SKILL_TREE_COPY.drawer.relatedStacksTitle}
            </h3>
            {relatedStacks.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {SKILL_TREE_COPY.drawer.noRelatedStacks}
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {relatedStacks.map((stack) => (
                  <div
                    key={stack.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {stack.name}
                        </span>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {stack.layer}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {stack.language ?? stack.slug}
                        {stack.defaultPort ? ` · :${stack.defaultPort}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={`/calculator?stack=${encodeURIComponent(stack.slug)}`}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Calculator className="h-3 w-3" />
                        <span>{SKILL_TREE_COPY.drawer.openCalculatorLabel}</span>
                      </Link>
                      {stack.repoUrl ? (
                        <a
                          href={stack.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          <span>GitHub</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
          <span className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
            slug: {node.slug}
          </span>
          <Can permission="admin:access">
            <div className="flex items-center gap-2">
              {deleteError ? (
                <span className="text-xs text-red-600 dark:text-red-400">
                  {deleteError}
                </span>
              ) : null}
              {confirmDelete ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isDeleting}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-9"
                  >
                    Hủy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isDeleting}
                    onClick={async () => {
                      setIsDeleting(true);
                      setDeleteError(null);
                      try {
                        await deleteAdminSkillNode(node.id);
                        setConfirmDelete(false);
                        onDeletedNode?.(node.id);
                        onClose();
                      } catch (err) {
                        setDeleteError(
                          err instanceof Error
                            ? err.message
                            : "Không thể xóa bài học."
                        );
                      } finally {
                        setIsDeleting(false);
                      }
                    }}
                    className="min-h-9 gap-1.5 bg-red-600 text-white hover:bg-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isDeleting ? "Đang xóa..." : "Xác nhận xóa"}</span>
                  </Button>
                </>
              ) : (
                <>
                  {onEditNode ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        onEditNode({
                          ...node,
                          ...(detail ?? {}),
                          children: node.children,
                          completed: node.completed,
                          updatedAt: node.updatedAt,
                        })
                      }
                      className="min-h-9 gap-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Sửa bài học</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmDelete(true)}
                    className="min-h-9 gap-1.5 border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa bài học</span>
                  </Button>
                </>
              )}
            </div>
          </Can>
        </footer>
      </aside>
    </div>
  );
}
