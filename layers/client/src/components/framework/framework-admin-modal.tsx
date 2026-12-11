"use client";

import { useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createAdminStack, updateAdminStack } from "@/lib/admin-api";
import type { TechStackItem } from "@/types/skills";

const STACK_LAYERS = [
  "client",
  "server",
  "ai",
  "database",
  "cache",
  "mobile",
  "desktop",
  "blockchain",
  "cli",
  "extension",
  "game",
  "iot",
  "devops",
] as const;

export interface FrameworkAdminModalProps {
  mode: "create" | "edit";
  initialStack?: TechStackItem | null;
  onClose: () => void;
  onSaved: (saved: TechStackItem) => void;
}

export function FrameworkAdminModal({
  mode,
  initialStack,
  onClose,
  onSaved,
}: FrameworkAdminModalProps) {
  const [name, setName] = useState(initialStack?.name ?? "");
  const [layer, setLayer] = useState(initialStack?.layer ?? "ai");
  const [language, setLanguage] = useState(initialStack?.language ?? "");
  const [defaultPort, setDefaultPort] = useState(
    initialStack?.defaultPort != null ? String(initialStack.defaultPort) : ""
  );
  const [repoUrl, setRepoUrl] = useState(initialStack?.repoUrl ?? "");
  const [architectureOverview, setArchitectureOverview] = useState(
    initialStack?.architectureOverview ?? ""
  );
  const [whenToUse, setWhenToUse] = useState(initialStack?.whenToUse ?? "");
  const [whenToAvoid, setWhenToAvoid] = useState(
    initialStack?.whenToAvoid ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !layer.trim()) {
      setErrorMessage("Vui lòng nhập tên Framework và tầng kiến trúc.");
      return;
    }

    const parsedPort = defaultPort.trim()
      ? Number.parseInt(defaultPort.trim(), 10)
      : undefined;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const payload = {
        name: name.trim(),
        layer: layer.trim().toLowerCase(),
        language: language.trim() || undefined,
        defaultPort:
          parsedPort !== undefined && Number.isFinite(parsedPort)
            ? parsedPort
            : undefined,
        repoUrl: repoUrl.trim() || undefined,
        architectureOverview: architectureOverview.trim() || null,
        whenToUse: whenToUse.trim() || null,
        whenToAvoid: whenToAvoid.trim() || null,
      };

      const saved =
        mode === "edit" && initialStack
          ? await updateAdminStack(initialStack.id, payload)
          : await createAdminStack(payload);
      onSaved(saved);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : "Không thể lưu thông tin Framework."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="framework-admin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <h2
              id="framework-admin-modal-title"
              className="text-lg font-bold text-zinc-950 dark:text-zinc-50"
            >
              {mode === "edit"
                ? "Sửa Tổng quan & Vai trò kiến trúc"
                : "Thêm Framework mới"}
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Lưu trực tiếp vào PostgreSQL và làm mới cache Redis tức thì.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu Framework"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="fw-name-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tên Framework *
              </label>
              <Input
                id="fw-name-input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="FastAPI"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="fw-layer-select"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tầng kiến trúc *
              </label>
              <select
                id="fw-layer-select"
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {STACK_LAYERS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="fw-lang-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Ngôn ngữ
              </label>
              <Input
                id="fw-lang-input"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Python"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="fw-port-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Port mặc định
              </label>
              <Input
                id="fw-port-input"
                type="number"
                value={defaultPort}
                onChange={(e) => setDefaultPort(e.target.value)}
                placeholder="3100"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="fw-repo-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Repo URL (GitHub)
            </label>
            <Input
              id="fw-repo-input"
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="fw-overview-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Tổng quan &amp; Vai trò kiến trúc
            </label>
            <textarea
              id="fw-overview-input"
              rows={3}
              value={architectureOverview}
              onChange={(e) => setArchitectureOverview(e.target.value)}
              placeholder="Xử lý tìm kiếm ngữ nghĩa, RAG và kết nối mô hình ngôn ngữ lớn."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="fw-use-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Khi nào nên dùng
            </label>
            <textarea
              id="fw-use-input"
              rows={2}
              value={whenToUse}
              onChange={(e) => setWhenToUse(e.target.value)}
              placeholder="Sản phẩm cần hỏi đáp tài liệu, gợi ý thông minh hoặc phân tích văn bản."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="fw-avoid-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Khi nào nên tránh
            </label>
            <textarea
              id="fw-avoid-input"
              rows={2}
              value={whenToAvoid}
              onChange={(e) => setWhenToAvoid(e.target.value)}
              placeholder="Đồ án cơ bản chưa có dữ liệu tri thức hoặc không cần tính năng AI."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={onClose}
              className="min-h-10"
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting} className="min-h-10 gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{mode === "edit" ? "Lưu thay đổi" : "Thêm Framework"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
