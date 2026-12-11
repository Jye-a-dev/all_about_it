"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  FileEdit,
  Lock,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/useDebounce";
import {
  fetchSkillTree,
  updateAdminSkillNode,
  type UpdateSkillNodeDetailRequest,
} from "@/lib/skills-api";
import type { SkillTreeNode, SkillTreeResponse } from "@/types/skills";

const LessonDetailDrawer = dynamic(
  () => import("@/components/admin/lesson-detail-drawer"),
  { ssr: false }
);

const DEFAULT_LANGUAGES = [
  "Python",
  "Java",
  "Javascript",
  "Csharp",
  "PHP",
  "HTML/CSS",
  "Knowledge",
] as const;

const LEVELS = [
  "Starter",
  "Better",
  "Intermediate",
  "Welldone",
  "Master",
] as const;

type DetailStatusFilter = "" | "has_detail" | "missing_detail";

function flattenNodes(nodes: SkillTreeNode[]): SkillTreeNode[] {
  const result: SkillTreeNode[] = [];
  for (const node of nodes) {
    result.push(node);
    if (node.children?.length) {
      result.push(...flattenNodes(node.children));
    }
  }
  return result;
}

function hasLessonDetail(node: SkillTreeNode): boolean {
  return Boolean(
    node.summary?.trim() || node.practiceNote?.trim() || node.isAdminEdited
  );
}

export default function AdminProgrammingLanguagePage() {
  const [treeData, setTreeData] = useState<SkillTreeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 200);
  const [languageFilter, setLanguageFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [detailFilter, setDetailFilter] = useState<DetailStatusFilter>("");

  const [editingNode, setEditingNode] = useState<SkillTreeNode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const loadLessons = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSkillTree();
      setTreeData(data);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : "Không thể tải danh sách bài học từ máy chủ."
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
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : "Không thể tải danh sách bài học từ máy chủ."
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
    if (!treeData?.tracks?.length) return [];
    return treeData.tracks.flatMap((track) => flattenNodes(track.nodes));
  }, [treeData]);

  const languageOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_LANGUAGES);
    for (const node of allNodes) {
      if (node.pillar === "Knowledge") {
        set.add("Knowledge");
      } else if (node.category) {
        set.add(node.category);
      }
    }
    return Array.from(set);
  }, [allNodes]);

  const filteredNodes = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return allNodes.filter((node) => {
      if (languageFilter) {
        if (languageFilter === "Knowledge") {
          if (
            node.pillar.toLowerCase() !== "knowledge" &&
            node.category.toLowerCase() !== "knowledge"
          ) {
            return false;
          }
        } else if (
          node.category.toLowerCase() !== languageFilter.toLowerCase()
        ) {
          return false;
        }
      }

      if (
        levelFilter &&
        (node.level ?? "Starter").toLowerCase() !== levelFilter.toLowerCase()
      ) {
        return false;
      }

      const detailed = hasLessonDetail(node);
      if (detailFilter === "has_detail" && !detailed) return false;
      if (detailFilter === "missing_detail" && detailed) return false;

      if (q) {
        const haystack = `${node.title} ${node.topic ?? ""} ${node.category} ${node.slug}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allNodes, languageFilter, levelFilter, detailFilter, debouncedSearch]);

  const handleSaveDetail = async (
    id: string,
    payload: UpdateSkillNodeDetailRequest
  ) => {
    setIsSubmitting(true);
    setDrawerError(null);
    try {
      await updateAdminSkillNode(id, payload);
      setEditingNode(null);
      await loadLessons();
    } catch (err) {
      setDrawerError(
        err instanceof Error && err.message
          ? err.message
          : "Không thể lưu nội dung chi tiết bài học."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            ADMIN / PROGRAMMING_LANGUAGE
          </p>
          <div className="flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
            <BookOpen className="h-5 w-5" />
            <h2>Quản trị Ngôn ngữ lập trình &amp; Bài học</h2>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p>
              Danh mục bài học gốc (Pillar, Ngôn ngữ, Cấp độ, Chủ đề, Tên bài
              học, File URL) được đồng bộ 1 chiều từ Google Drive. Tại đây Admin
              biên tập Mục tiêu bài học, Gợi ý thực hành và Nội dung Markdown
              chi tiết.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên bài học, chủ đề..."
              aria-label="Tìm kiếm bài học"
              className="min-h-11 pl-9"
            />
          </div>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            aria-label="Lọc theo ngôn ngữ"
            className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Tất cả ngôn ngữ</option>
            {languageOptions.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Lọc theo cấp độ"
            className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Tất cả cấp độ</option>
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>

          <select
            value={detailFilter}
            onChange={(e) =>
              setDetailFilter(e.target.value as DetailStatusFilter)
            }
            aria-label="Lọc theo trạng thái chi tiết"
            className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Tất cả trạng thái chi tiết</option>
            <option value="has_detail">Đã có chi tiết</option>
            <option value="missing_detail">Chưa có chi tiết</option>
          </select>
        </div>
      </section>

      {isLoading ? (
        <div
          aria-label="Đang tải danh sách bài học"
          className="space-y-2"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/60 dark:bg-red-950/30"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                Lỗi tải danh sách bài học
              </h3>
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                {loadError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadLessons()}
                className="mt-3 min-h-11 gap-2"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Thử lại</span>
              </Button>
            </div>
          </div>
        </div>
      ) : filteredNodes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Không tìm thấy bài học phù hợp
          </h3>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Thử thay đổi bộ lọc hoặc chạy đồng bộ Google Drive tại trang Admin
            tổng quan.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ngôn ngữ</th>
                  <th className="px-4 py-3 font-semibold">Cấp độ</th>
                  <th className="px-4 py-3 font-semibold">Chủ đề</th>
                  <th className="px-4 py-3 font-semibold">Tên bài học</th>
                  <th className="px-4 py-3 font-semibold">
                    Trạng thái chi tiết
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredNodes.map((node) => {
                  const detailed = hasLessonDetail(node);
                  return (
                    <tr
                      key={node.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/60"
                    >
                      <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                        {node.category}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        {node.level ?? "Starter"}
                      </td>
                      <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                        {node.topic ?? "Chung"}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {node.title}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {node.slug}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {detailed ? (
                          <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Đã có chi tiết
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            Chưa bổ sung chi tiết
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDrawerError(null);
                            setEditingNode(node);
                          }}
                          className="min-h-11 gap-1.5"
                        >
                          <FileEdit className="h-3.5 w-3.5" />
                          <span>CRUD Chi tiết</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingNode ? (
        <LessonDetailDrawer
          key={editingNode.id}
          node={editingNode}
          isSubmitting={isSubmitting}
          errorMessage={drawerError}
          onClose={() => setEditingNode(null)}
          onSave={handleSaveDetail}
        />
      ) : null}
    </div>
  );
}
