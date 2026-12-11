"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Lock, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UpdateStackDetailRequest } from "@/types/admin";
import type { TechStackItem } from "@/types/skills";

export interface StackDetailDrawerProps {
  stack: TechStackItem;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (id: string, payload: UpdateStackDetailRequest) => Promise<void>;
}

export default function StackDetailDrawer({
  stack,
  isSubmitting,
  errorMessage,
  onClose,
  onSave,
}: StackDetailDrawerProps) {
  const [architectureOverview, setArchitectureOverview] = useState(
    stack.architectureOverview ?? ""
  );
  const [whenToUse, setWhenToUse] = useState(stack.whenToUse ?? "");
  const [whenToAvoid, setWhenToAvoid] = useState(stack.whenToAvoid ?? "");
  const [detailNotes, setDetailNotes] = useState(stack.detailNotes ?? "");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave(stack.id, {
      architectureOverview: architectureOverview.trim() || null,
      whenToUse: whenToUse.trim() || null,
      whenToAvoid: whenToAvoid.trim() || null,
      detailNotes: detailNotes.trim() || null,
    });
  };

  const handleClearDetails = async () => {
    await onSave(stack.id, {
      architectureOverview: null,
      whenToUse: null,
      whenToAvoid: null,
      detailNotes: null,
    });
    setConfirmClear(false);
  };

  const hasAnyDetail = Boolean(
    stack.architectureOverview?.trim() ||
      stack.whenToUse?.trim() ||
      stack.whenToAvoid?.trim() ||
      stack.detailNotes?.trim()
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stack-detail-drawer-title"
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
              CRUD Chi tiết Framework
            </p>
            <h2
              id="stack-detail-drawer-title"
              className="mt-1 truncate text-xl font-bold text-zinc-950 dark:text-zinc-50"
            >
              {stack.name}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {stack.slug}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết Framework"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 flex-1 space-y-6">
          <section className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Thông tin gốc từ Google Sheets (Khóa chỉnh sửa)</span>
              </div>
              <span className="rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                Quản lý trong Google Sheets
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="locked-stack-name"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Tên Framework *
                </label>
                <Input
                  id="locked-stack-name"
                  value={stack.name}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-stack-layer"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Tầng kiến trúc *
                </label>
                <Input
                  id="locked-stack-layer"
                  value={stack.layer}
                  readOnly
                  disabled
                  className="bg-zinc-100 font-mono text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-stack-language"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Ngôn ngữ
                </label>
                <Input
                  id="locked-stack-language"
                  value={stack.language ?? "Chưa khai báo"}
                  readOnly
                  disabled
                  className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div>
                <label
                  htmlFor="locked-stack-port"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Port mặc định
                </label>
                <Input
                  id="locked-stack-port"
                  value={stack.defaultPort != null ? String(stack.defaultPort) : "Auto"}
                  readOnly
                  disabled
                  className="bg-zinc-100 font-mono text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="locked-stack-repo"
                  className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Repo URL (GitHub)
                </label>
                <Input
                  id="locked-stack-repo"
                  value={stack.repoUrl ?? "Chưa gắn repo"}
                  readOnly
                  disabled
                  className="bg-zinc-100 font-mono text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300">
              Nội dung chi tiết Framework (Biên tập trên Web)
            </h3>

            <div>
              <label
                htmlFor="detail-architecture-overview"
                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                Tổng quan &amp; Vai trò kiến trúc
              </label>
              <textarea
                id="detail-architecture-overview"
                rows={3}
                value={architectureOverview}
                onChange={(e) => setArchitectureOverview(e.target.value)}
                placeholder="Mô tả vai trò kiến trúc, điểm nổi bật trong hệ thống nhiều tầng..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="detail-when-to-use"
                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                Khi nào nên dùng
              </label>
              <textarea
                id="detail-when-to-use"
                rows={3}
                value={whenToUse}
                onChange={(e) => setWhenToUse(e.target.value)}
                placeholder="Ví dụ: Sản phẩm cần hỏi đáp tài liệu, gợi ý thông minh hoặc phân tích văn bản."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="detail-when-to-avoid"
                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                Khi nào nên tránh
              </label>
              <textarea
                id="detail-when-to-avoid"
                rows={3}
                value={whenToAvoid}
                onChange={(e) => setWhenToAvoid(e.target.value)}
                placeholder="Ví dụ: Đồ án cơ bản chưa có dữ liệu tri thức hoặc không cần tính năng AI."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="detail-notes"
                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                Lưu ý kỹ thuật / Cấu hình bổ sung (Tùy chọn)
              </label>
              <textarea
                id="detail-notes"
                rows={3}
                value={detailNotes}
                onChange={(e) => setDetailNotes(e.target.value)}
                placeholder="Các lưu ý triển khai Docker, biến môi trường hoặc tối ưu hiệu năng..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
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
