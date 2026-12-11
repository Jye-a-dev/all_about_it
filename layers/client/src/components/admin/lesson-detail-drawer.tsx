"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Eye, FileCode2, Lock, Save, Trash2, X } from "lucide-react";
import { MarkdownRenderer } from "@/components/skill-tree/markdown-renderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchSkillNodeDetail,
  type UpdateSkillNodeDetailRequest,
} from "@/lib/skills-api";
import type { SkillTreeNode } from "@/types/skills";
import { cn } from "@/utils/cn";

export interface LessonDetailDrawerProps {
  node: SkillTreeNode;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (id: string, payload: UpdateSkillNodeDetailRequest) => Promise<void>;
}

function extractExtraMarkdownBody(rawContentMd?: string): string {
  if (!rawContentMd) return "";
  return rawContentMd
    .replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n?/, "")
    .replace(/^##\s+Mục tiêu bài học\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, "")
    .replace(/^##\s+Gợi ý thực hành\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, "")
    .replace(/^##\s+Mã nguồn tham khảo\s*\r?\n[\s\S]*?(?=^##\s+|$)/m, "")
    .trim();
}

export default function LessonDetailDrawer({
  node,
  isSubmitting,
  errorMessage,
  onClose,
  onSave,
}: LessonDetailDrawerProps) {
  const [summary, setSummary] = useState(node.summary ?? "");
  const [practiceNote, setPracticeNote] = useState(node.practiceNote ?? "");
  const [contentMd, setContentMd] = useState("");
  const [isLoadingDetail, setIsLoadingDetail] = useState(true);
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSkillNodeDetail(node.id)
      .then((detail) => {
        if (!active) return;
        if (detail.summary !== undefined) {
          setSummary(detail.summary ?? "");
        }
        if (detail.practiceNote !== undefined) {
          setPracticeNote(detail.practiceNote ?? "");
        }
        setContentMd(extractExtraMarkdownBody(detail.contentMd));
      })
      .catch(() => {
        // Keep tree metadata if detail fetch fails
      })
      .finally(() => {
        if (active) setIsLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [node.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const previewMarkdown = useMemo(() => {
    const parts: string[] = [];
    if (summary.trim()) {
      parts.push(`## Mục tiêu bài học\n${summary.trim()}`);
    }
    if (practiceNote.trim()) {
      parts.push(`## Gợi ý thực hành\n${practiceNote.trim()}`);
    }
    if (contentMd.trim()) {
      parts.push(contentMd.trim());
    }
    return parts.join("\n\n") || "*Chưa có nội dung chi tiết.*";
  }, [summary, practiceNote, contentMd]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave(node.id, {
      summary: summary.trim() || null,
      practiceNote: practiceNote.trim() || null,
      contentMd: contentMd.trim() || null,
    });
  };

  const handleClearDetails = async () => {
    await onSave(node.id, {
      summary: null,
      practiceNote: null,
      contentMd: null,
    });
    setConfirmClear(false);
  };

  const hasAnyDetail = Boolean(
    node.summary?.trim() ||
      node.practiceNote?.trim() ||
      contentMd.trim() ||
      node.isAdminEdited
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-detail-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="workbench-drawer-in flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase text-zinc-500 dark:text-zinc-400">
              CRUD Chi tiết Bài học
            </p>
            <h2
              id="lesson-detail-drawer-title"
              className="mt-1 text-lg font-bold text-zinc-950 dark:text-zinc-50"
            >
              {node.title}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {node.slug}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết bài học"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-5 flex-1 space-y-6"
        >
          <section className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Thông tin gốc từ Google Drive (Khóa chỉnh sửa)</span>
              </div>
              <span className="rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                Quản lý trong Google Drive
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="locked-lesson-pillar"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Pillar
                </label>
                <Input
                  id="locked-lesson-pillar"
                  value={node.pillar}
                  readOnly
                  disabled
                  className="bg-zinc-100 font-mono text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-lesson-category"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Ngôn ngữ / Nhóm
                </label>
                <Input
                  id="locked-lesson-category"
                  value={node.category}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-lesson-level"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Cấp độ
                </label>
                <Input
                  id="locked-lesson-level"
                  value={node.level ?? "Starter"}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-lesson-topic"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Chủ đề
                </label>
                <Input
                  id="locked-lesson-topic"
                  value={node.topic ?? "Chung"}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="locked-lesson-title"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Tên bài học
                </label>
                <Input
                  id="locked-lesson-title"
                  value={node.title}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="locked-lesson-url"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Repo / File URL
                </label>
                <Input
                  id="locked-lesson-url"
                  value={
                    node.referenceUrl ??
                    node.sourcePath ??
                    "Chưa gắn liên kết tham khảo"
                  }
                  readOnly
                  disabled
                  className="bg-zinc-100 font-mono text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
                Nội dung chi tiết bài học (Biên tập trên Web)
              </h3>

              <div
                role="tablist"
                aria-label="Chế độ soạn thảo bài học"
                className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "edit"}
                  onClick={() => setActiveTab("edit")}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                    activeTab === "edit"
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>Soạn thảo</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "preview"}
                  onClick={() => setActiveTab("preview")}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                    activeTab === "preview"
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Xem trước (Preview)</span>
                </button>
              </div>
            </div>

            {isLoadingDetail ? (
              <div className="h-40 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-900/50" />
            ) : activeTab === "preview" ? (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <MarkdownRenderer content={previewMarkdown} />
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="lesson-summary"
                    className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    Mục tiêu bài học
                  </label>
                  <textarea
                    id="lesson-summary"
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Ví dụ: Hiểu cơ chế gán biến động, kiểm tra kiểu bằng type() và chuyển đổi qua lại giữa các kiểu nguyên thủy."
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lesson-practice-note"
                    className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    Gợi ý thực hành
                  </label>
                  <textarea
                    id="lesson-practice-note"
                    rows={3}
                    value={practiceNote}
                    onChange={(e) => setPracticeNote(e.target.value)}
                    placeholder="Ví dụ: Bài tập: Nhập chuỗi số thực từ bàn phím, ép kiểu sang float và int, in ra giá trị kèm kiểu dữ liệu trước/sau khi ép."
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lesson-content-md"
                    className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    Nội dung chi tiết (Markdown)
                  </label>
                  <textarea
                    id="lesson-content-md"
                    rows={7}
                    value={contentMd}
                    onChange={(e) => setContentMd(e.target.value)}
                    placeholder="## Ví dụ minh họa&#10;```python&#10;x = float(input())&#10;print(int(x), type(x))&#10;```"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </>
            )}
          </section>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div>
              {hasAnyDetail ? (
                confirmClear ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => setConfirmClear(false)}
                      className="min-h-11"
                    >
                      Hủy
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => void handleClearDetails()}
                      className="min-h-11 gap-1.5 bg-red-600 text-white hover:bg-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xác nhận xóa chi tiết</span>
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => setConfirmClear(true)}
                    className="min-h-11 gap-1.5 border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa nội dung chi tiết</span>
                  </Button>
                )
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-11"
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 gap-1.5"
              >
                <Save className="h-4 w-4" />
                <span>{isSubmitting ? "Đang lưu..." : "Lưu chi tiết"}</span>
              </Button>
            </div>
          </div>
        </form>
      </aside>
    </div>
  );
}
