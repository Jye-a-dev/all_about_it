"use client";

import { useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  KNOWN_PROGRAMMING_LANGUAGES,
  PROGRAMMING_LANGUAGE_LEVELS,
} from "@/components/skill-tree/skill-tree-utils";
import {
  createAdminSkillNode,
  updateAdminSkillNode,
} from "@/lib/skills-api";
import type { SkillTreeNode } from "@/types/skills";

export interface SkillNodeAdminModalProps {
  mode: "create" | "edit";
  initialNode?: SkillTreeNode | null;
  defaultLanguage?: string;
  onClose: () => void;
  onSaved: () => void;
}

export function SkillNodeAdminModal({
  mode,
  initialNode,
  defaultLanguage,
  onClose,
  onSaved,
}: SkillNodeAdminModalProps) {
  const [language, setLanguage] = useState(
    initialNode?.category ?? defaultLanguage ?? "Python"
  );
  const [level, setLevel] = useState(initialNode?.level ?? "Starter");
  const [topic, setTopic] = useState(initialNode?.topic ?? "Chung");
  const [orderIndex, setOrderIndex] = useState(
    String(initialNode?.orderIndex ?? 1)
  );
  const [title, setTitle] = useState(initialNode?.title ?? "");
  const [summary, setSummary] = useState(initialNode?.summary ?? "");
  const [practiceNote, setPracticeNote] = useState(
    initialNode?.practiceNote ?? ""
  );
  const [referenceUrl, setReferenceUrl] = useState(
    initialNode?.referenceUrl ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!language.trim() || !title.trim()) {
      setErrorMessage("Vui lòng nhập tên ngôn ngữ và tên bài học.");
      return;
    }

    const parsedOrder = Number.parseInt(orderIndex, 10);
    const safeOrder =
      Number.isFinite(parsedOrder) && parsedOrder > 0 ? parsedOrder : 1;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const payload = {
        pillar: initialNode?.pillar ?? "Programming_Language",
        language: language.trim(),
        level: level.trim() || "Starter",
        topic: topic.trim() || "Chung",
        orderIndex: safeOrder,
        title: title.trim(),
        summary: summary.trim() || undefined,
        practiceNote: practiceNote.trim() || undefined,
        referenceUrl: referenceUrl.trim() || null,
      };

      if (mode === "edit" && initialNode) {
        await updateAdminSkillNode(initialNode.id, payload);
      } else {
        await createAdminSkillNode(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : "Không thể lưu bài học."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-admin-modal-title"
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
              id="skill-admin-modal-title"
              className="text-lg font-bold text-zinc-950 dark:text-zinc-50"
            >
              {mode === "edit" ? "Chỉnh sửa bài học" : "Thêm ngôn ngữ / bài học"}
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Thay đổi được lưu vào PostgreSQL và làm mới cache Redis ngay lập tức.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu bài học"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="skill-lang-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Ngôn ngữ *
              </label>
              <Input
                id="skill-lang-input"
                list="known-languages-list"
                required
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Python"
              />
              <datalist id="known-languages-list">
                {KNOWN_PROGRAMMING_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="skill-level-select"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Cấp độ
              </label>
              <select
                id="skill-level-select"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {PROGRAMMING_LANGUAGE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label
                htmlFor="skill-topic-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Chủ đề
              </label>
              <Input
                id="skill-topic-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Biến & Kiểu dữ liệu"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="skill-order-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                STT
              </label>
              <Input
                id="skill-order-input"
                type="number"
                min={1}
                value={orderIndex}
                onChange={(e) => setOrderIndex(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="skill-title-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Tên bài học *
            </label>
            <Input
              id="skill-title-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Khai báo biến & Ép kiểu dữ liệu (int, float, str, bool)"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="skill-summary-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Mục tiêu bài học
            </label>
            <textarea
              id="skill-summary-input"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Hiểu cơ chế gán biến động, kiểm tra kiểu bằng type() và chuyển đổi qua lại giữa các kiểu nguyên thủy."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="skill-practice-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Gợi ý thực hành
            </label>
            <textarea
              id="skill-practice-input"
              rows={3}
              value={practiceNote}
              onChange={(e) => setPracticeNote(e.target.value)}
              placeholder="Bài tập: Nhập chuỗi số thực từ bàn phím, ép kiểu sang float và int, in ra giá trị kèm kiểu dữ liệu trước/sau khi ép."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="skill-url-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              URL tham khảo
            </label>
            <Input
              id="skill-url-input"
              type="url"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="https://github.com/..."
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
              <span>{mode === "edit" ? "Lưu thay đổi" : "Tạo bài học"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
