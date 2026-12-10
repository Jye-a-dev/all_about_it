"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRESETS_COPY } from "@/constants/copy";
import type { UpdatePresetRequest } from "@/lib/presets-api";
import type { CalculatorScale, PresetRecord } from "@/types/calculator";

const SCALES: readonly CalculatorScale[] = ["Solo", "ĐAMH", "ĐATN", "Start Up"];

interface PresetEditModalProps {
  preset: PresetRecord;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (id: string, payload: UpdatePresetRequest) => Promise<void>;
}

export default function PresetEditModal({
  preset,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: PresetEditModalProps) {
  const [title, setTitle] = useState(preset.title);
  const [scale, setScale] = useState<CalculatorScale>(
    (SCALES.includes(preset.scale as CalculatorScale)
      ? preset.scale
      : "Solo") as CalculatorScale
  );
  const [field, setField] = useState(preset.field ?? "");
  const [domain, setDomain] = useState(preset.domain ?? "");
  const [generatedEnv, setGeneratedEnv] = useState(preset.generatedEnv ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 120) {
      setLocalError(PRESETS_COPY.editModal.titleLengthError);
      return;
    }
    setLocalError(null);
    await onSubmit(preset.id, {
      title: trimmedTitle,
      scale,
      field: field.trim() || undefined,
      domain: domain.trim() || undefined,
      generatedEnv: generatedEnv.trim() ? generatedEnv : undefined,
    });
  };

  const displayError = localError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={PRESETS_COPY.editModal.title}
    >
      <div className="workbench-panel-in w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {PRESETS_COPY.editModal.title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={PRESETS_COPY.editModal.closeAriaLabel}
            className="min-h-[44px] min-w-[44px] p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="edit-preset-title"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              {PRESETS_COPY.editModal.titleLabel}
            </label>
            <Input
              id="edit-preset-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={PRESETS_COPY.editModal.titlePlaceholder}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-preset-scale"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {PRESETS_COPY.editModal.scaleLabel}
              </label>
              <select
                id="edit-preset-scale"
                value={scale}
                onChange={(e) => setScale(e.target.value as CalculatorScale)}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {SCALES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-preset-field"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {PRESETS_COPY.editModal.fieldLabel}
              </label>
              <Input
                id="edit-preset-field"
                value={field}
                onChange={(e) => setField(e.target.value)}
                placeholder={PRESETS_COPY.editModal.fieldPlaceholder}
              />
            </div>

            <div>
              <label
                htmlFor="edit-preset-domain"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {PRESETS_COPY.editModal.domainLabel}
              </label>
              <Input
                id="edit-preset-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder={PRESETS_COPY.editModal.domainPlaceholder}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-preset-env"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              {PRESETS_COPY.editModal.envLabel}
            </label>
            <textarea
              id="edit-preset-env"
              rows={5}
              value={generatedEnv}
              onChange={(e) => setGeneratedEnv(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-transparent p-3 font-mono text-xs text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:text-zinc-100"
            />
          </div>

          {displayError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {displayError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px]"
            >
              {PRESETS_COPY.editModal.cancelLabel}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px]"
            >
              {isSubmitting
                ? PRESETS_COPY.editModal.submittingLabel
                : PRESETS_COPY.editModal.submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
