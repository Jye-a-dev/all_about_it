"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Minus,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_COPY } from "@/constants/copy";
import type {
  CmsValidationErrorDetail,
  SyncExecutionResponse,
} from "@/types/admin";

export interface CmsSyncPreviewModalProps {
  isOpen: boolean;
  previewResult: SyncExecutionResponse | null;
  validationErrors: CmsValidationErrorDetail[];
  isConfirming: boolean;
  syncProgressMessage?: string | null;
  syncErrorMessage?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

type DiffTab = "added" | "changed" | "removed";

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (Array.isArray(val)) return val.join(", ") || "—";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function CmsSyncPreviewModal({
  isOpen,
  previewResult,
  validationErrors,
  isConfirming,
  syncProgressMessage,
  syncErrorMessage,
  onConfirm,
  onClose,
}: CmsSyncPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<DiffTab>("added");

  if (!isOpen) return null;

  const hasErrors = validationErrors.length > 0;
  const diff = previewResult?.diff;
  const summary = diff?.summary ?? {
    addedCount: 0,
    changedCount: 0,
    removedCount: 0,
    unchangedCount: 0,
  };
  const copy = ADMIN_COPY.dashboard.sync.diffModal;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-sync-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
    >
      <div className="workbench-drawer-in flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div>
            <h3
              id="cms-sync-preview-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {hasErrors ? copy.errorTitle : copy.title}
            </h3>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {hasErrors
                ? ADMIN_COPY.dashboard.sync.error422Subtitle
                : copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label={copy.closeAriaLabel}
            onClick={onClose}
            disabled={isConfirming}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {isConfirming && syncProgressMessage ? (
            <div
              role="status"
              className="mb-4 flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-600 dark:text-zinc-300" />
              <span>{syncProgressMessage}</span>
            </div>
          ) : null}

          {!hasErrors && syncErrorMessage ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{syncErrorMessage}</span>
            </div>
          ) : null}

          {hasErrors ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 dark:border-red-900/60 dark:bg-red-950/30">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-red-900 dark:text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{ADMIN_COPY.dashboard.sync.error422Title}</span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-red-200 bg-white dark:border-red-900/60 dark:bg-zinc-950">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-red-200 bg-red-100/60 text-red-900 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">
                        {ADMIN_COPY.dashboard.sync.tableHeaders.sheetTab}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {ADMIN_COPY.dashboard.sync.tableHeaders.rowNumber}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {ADMIN_COPY.dashboard.sync.tableHeaders.field}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {ADMIN_COPY.dashboard.sync.tableHeaders.message}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100 dark:divide-red-900/40">
                    {validationErrors.map((err, idx) => (
                      <tr
                        key={`${err.sheetTab}-${err.rowNumber}-${err.field}-${idx}`}
                        className="text-zinc-800 dark:text-zinc-200"
                      >
                        <td className="px-3 py-2 font-mono">{err.sheetTab}</td>
                        <td className="px-3 py-2 font-mono">{err.rowNumber}</td>
                        <td className="px-3 py-2 font-mono">{err.field}</td>
                        <td className="px-3 py-2">{err.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("added")}
                  className={`flex min-h-11 items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    activeTab === "added"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{copy.addedLabel}</span>
                  </span>
                  <span className="font-mono font-bold">{summary.addedCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("changed")}
                  className={`flex min-h-11 items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    activeTab === "changed"
                      ? "border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{copy.changedLabel}</span>
                  </span>
                  <span className="font-mono font-bold">{summary.changedCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("removed")}
                  className={`flex min-h-11 items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    activeTab === "removed"
                      ? "border-red-500 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/50 dark:text-red-200"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Minus className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                    <span>{copy.removedLabel}</span>
                  </span>
                  <span className="font-mono font-bold">{summary.removedCount}</span>
                </button>

                <div className="flex min-h-11 items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <span>{copy.unchangedLabel}</span>
                  <span className="font-mono font-bold">{summary.unchangedCount}</span>
                </div>
              </div>

              {activeTab === "added" ? (
                <div className="space-y-2">
                  {diff && diff.added.length > 0 ? (
                    diff.added.map((item) => (
                      <div
                        key={`add-${item.entityType}-${item.slug}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                            + {item.entityType}
                          </span>
                          <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </span>
                          <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
                            ({item.slug})
                          </span>
                        </div>
                        {item.layer ? (
                          <span className="shrink-0 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.layer}
                          </span>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                      {copy.emptyAdded}
                    </p>
                  )}
                </div>
              ) : null}

              {activeTab === "changed" ? (
                <div className="space-y-2.5">
                  {diff && diff.changed.length > 0 ? (
                    diff.changed.map((item) => (
                      <div
                        key={`chg-${item.entityType}-${item.slug}`}
                        className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                              ~ {item.entityType}
                            </span>
                            <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.name}
                            </span>
                            <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
                              ({item.slug})
                            </span>
                          </div>
                          {item.layer ? (
                            <span className="shrink-0 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              {item.layer}
                            </span>
                          ) : null}
                        </div>
                        <ul className="mt-2 space-y-1 border-t border-amber-200/70 pt-2 font-mono text-[11px] dark:border-amber-900/40">
                          {item.changes.map((chg) => (
                            <li
                              key={chg.field}
                              className="flex flex-wrap items-center gap-1.5 text-zinc-700 dark:text-zinc-300"
                            >
                              <span className="font-semibold">{chg.field}:</span>
                              <span className="text-red-700 line-through dark:text-red-400">
                                {formatDiffValue(chg.oldValue)}
                              </span>
                              <span>→</span>
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {formatDiffValue(chg.newValue)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                      {copy.emptyChanged}
                    </p>
                  )}
                </div>
              ) : null}

              {activeTab === "removed" ? (
                <div className="space-y-2">
                  {diff && diff.removed.length > 0 ? (
                    diff.removed.map((item) => (
                      <div
                        key={`rem-${item.entityType}-${item.slug}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 px-3.5 py-2.5 text-xs dark:border-red-900/50 dark:bg-red-950/20"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-red-800 dark:bg-red-900/60 dark:text-red-200">
                            - {item.entityType}
                          </span>
                          <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </span>
                          <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
                            ({item.slug})
                          </span>
                        </div>
                        {item.layer ? (
                          <span className="shrink-0 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                            {item.layer}
                          </span>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                      {copy.emptyRemoved}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isConfirming}
            className="min-h-11"
          >
            {copy.cancelButton}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onConfirm}
            disabled={hasErrors || isConfirming}
            className="min-h-11 gap-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{isConfirming ? copy.confirmingButton : copy.confirmButton}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
