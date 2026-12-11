"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BookmarkPlus, CheckCircle2, LogIn, X } from "lucide-react";
import { Can } from "@/components/auth/can";
import { formatEnvPreview } from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CALCULATOR_COPY } from "@/constants/copy";
import { createPreset } from "@/lib/calculator-api";
import { useAuth } from "@/providers/auth-provider";
import type {
  CalculatorScale,
  EstimateArchitectureResult,
  PresetRecord,
} from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";

export interface SavePresetModalProps {
  scale: CalculatorScale;
  field: string;
  domain: string;
  selectedByLayer: Record<string, TechStackItem | undefined>;
  estimate: EstimateArchitectureResult | null;
}

export function SavePresetModal({
  scale,
  field,
  domain,
  selectedByLayer,
  estimate,
}: SavePresetModalProps) {
  const { loginWithGitHub } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [title, setTitle] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedPreset, setSavedPreset] = useState<PresetRecord | null>(null);

  const selectedLayersJson = Object.entries(selectedByLayer).reduce<
    Record<string, string>
  >((acc, [layer, stack]) => {
    if (stack) {
      acc[layer] = stack.slug;
    }
    return acc;
  }, {});

  const handleOpenModal = () => {
    setValidationError(null);
    setSubmitError(null);
    setSavedPreset(null);
    setIsOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();

    if (trimmed.length < 2 || trimmed.length > 120) {
      setValidationError("Tên Preset phải từ 2 đến 120 ký tự.");
      return;
    }

    if (Object.keys(selectedLayersJson).length === 0) {
      setValidationError(
        "Vui lòng chọn ít nhất 1 TechStack vào khe tầng trước khi lưu Preset."
      );
      return;
    }

    setValidationError(null);
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const generatedEnv = estimate
        ? formatEnvPreview(estimate.infrastructureEstimate.envPreview)
        : undefined;

      const created = await createPreset({
        title: trimmed,
        field: field.trim() || undefined,
        domain: domain.trim() || undefined,
        scale,
        selectedLayersJson,
        generatedEnv,
      });
      setSavedPreset(created);
      setTitle("");
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Không thể lưu Preset vào PostgreSQL."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <Can
        permission="presets:manage"
        fallback={
          <div className="flex flex-col items-end gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setShowGuestPrompt(true)}
              className="gap-2"
            >
              <BookmarkPlus className="h-4 w-4" />
              <span>Lưu Preset</span>
            </Button>
            {showGuestPrompt ? (
              <div
                role="status"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              >
                <span>
                  Đăng nhập GitHub để lưu Preset kiến trúc cá nhân vào
                  PostgreSQL.
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => loginWithGitHub("/calculator")}
                  className="gap-1.5"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Đăng nhập GitHub</span>
                </Button>
              </div>
            ) : null}
          </div>
        }
      >
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={handleOpenModal}
          className="gap-2"
        >
          <BookmarkPlus className="h-4 w-4" />
          <span>Lưu Preset</span>
        </Button>
      </Can>

      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-preset-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="workbench-panel-in w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="save-preset-modal-title"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {CALCULATOR_COPY.savePreset.modalTitle}
              </h2>
              <button
                type="button"
                aria-label={CALCULATOR_COPY.savePreset.closeAriaLabel}
                onClick={() => setIsOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {savedPreset ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">
                      Đã lưu Preset &ldquo;{savedPreset.title}&rdquo; thành công!
                    </p>
                    <p className="mt-0.5 opacity-90">
                      Quy mô: {savedPreset.scale} · Tầng đã chọn:{" "}
                      {Object.keys(savedPreset.selectedLayersJson).join(", ")}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                  >
                    Đóng
                  </Button>
                  <Link
                    href="/user/presets"
                    className="inline-flex h-8 items-center justify-center rounded-md bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    Xem My Presets
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="preset-title-input"
                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Tên Preset (2 – 120 ký tự)
                  </label>
                  <Input
                    id="preset-title-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: SaaS EdTech Modular Stack"
                    error={validationError ?? undefined}
                    autoFocus
                  />
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  <p>
                    <strong>Scale:</strong> {scale}
                    {field ? ` · Field: ${field}` : ""}
                    {domain ? ` · Domain: ${domain}` : ""}
                  </p>
                  <p className="mt-1 font-mono text-[11px]">
                    Layers:{" "}
                    {Object.keys(selectedLayersJson).length > 0
                      ? Object.entries(selectedLayersJson)
                          .map(([k, v]) => `${k}=${v}`)
                          .join(", ")
                      : "Chưa chọn stack nào"}
                  </p>
                </div>

                {submitError ? (
                  <p role="alert" className="text-xs text-red-600">
                    {submitError}
                  </p>
                ) : null}

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" size="sm" disabled={isSubmitting}>
                    {isSubmitting ? "Đang lưu..." : "Xác nhận lưu"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
