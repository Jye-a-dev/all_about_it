"use client";

import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRESETS_COPY } from "@/constants/copy";
import type { PresetRecord } from "@/types/calculator";

interface PresetDeleteModalProps {
  preset: PresetRecord;
  isDeleting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (id: string) => Promise<void>;
}

export default function PresetDeleteModal({
  preset,
  isDeleting,
  errorMessage,
  onClose,
  onConfirm,
}: PresetDeleteModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={PRESETS_COPY.deleteModal.title}
    >
      <div className="workbench-panel-in w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <Trash2 className="h-4 w-4" />
            <h2 className="text-base font-semibold">{PRESETS_COPY.deleteModal.title}</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={PRESETS_COPY.deleteModal.closeAriaLabel}
            className="min-h-[44px] min-w-[44px] p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
          {PRESETS_COPY.deleteModal.descriptionPrefix}{" "}
          <strong className="text-zinc-900 dark:text-zinc-100">{preset.title}</strong>
          {PRESETS_COPY.deleteModal.descriptionSuffix}
        </p>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isDeleting}
            className="min-h-[44px]"
          >
            {PRESETS_COPY.deleteModal.cancelLabel}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => void onConfirm(preset.id)}
            disabled={isDeleting}
            className="min-h-[44px]"
          >
            {isDeleting
              ? PRESETS_COPY.deleteModal.deletingLabel
              : PRESETS_COPY.deleteModal.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
