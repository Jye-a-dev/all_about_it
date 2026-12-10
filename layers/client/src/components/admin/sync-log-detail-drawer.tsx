"use client";

import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_COPY } from "@/constants/copy";
import type { CmsValidationErrorDetail, SyncLogRecord } from "@/types/admin";

interface SyncLogDetailDrawerProps {
  log: SyncLogRecord | null;
  isLoading: boolean;
  errorMessage: string | null;
  onClose: () => void;
}

function normalizeErrorDetails(
  raw: SyncLogRecord["errorDetailsJson"]
): CmsValidationErrorDetail[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is CmsValidationErrorDetail =>
      Boolean(item) &&
      typeof item === "object" &&
      "sheetTab" in item &&
      "rowNumber" in item &&
      "field" in item &&
      "message" in item
  );
}

export default function SyncLogDetailDrawer({
  log,
  isLoading,
  errorMessage,
  onClose,
}: SyncLogDetailDrawerProps) {
  const details = normalizeErrorDetails(log?.errorDetailsJson);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={ADMIN_COPY.syncLogs.drawer.title}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="workbench-drawer-in relative z-10 flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase text-zinc-500 dark:text-zinc-400">
              {log ? `${log.source} · ${log.status}` : "SYNC LOG"}
            </p>
            <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {ADMIN_COPY.syncLogs.drawer.title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={ADMIN_COPY.syncLogs.drawer.closeAriaLabel}
            className="min-h-[44px] min-w-[44px] p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {isLoading ? (
            <div
              aria-label={ADMIN_COPY.syncLogs.drawer.loadingAriaLabel}
              className="space-y-3"
            >
              <div className="h-16 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />
              <div className="h-32 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
            >
              {errorMessage}
            </div>
          ) : log ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {ADMIN_COPY.syncLogs.tableHeaders.records}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {log.recordsProcessed}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {ADMIN_COPY.syncLogs.drawer.snapshotLabel}
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-zinc-900 dark:text-zinc-100">
                    {log.snapshot?.versionHash ?? ADMIN_COPY.common.emptyValue}
                  </p>
                </div>
              </div>

              {log.errorMessage ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="text-[11px] font-semibold uppercase text-red-800 dark:text-red-300">
                    {ADMIN_COPY.syncLogs.drawer.errorMessageLabel}
                  </p>
                  <p className="mt-1 text-xs text-red-700 dark:text-red-200">
                    {log.errorMessage}
                  </p>
                </div>
              ) : null}

              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{ADMIN_COPY.syncLogs.drawer.errorDetailsHeading}</span>
                </div>

                {details.length === 0 ? (
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {ADMIN_COPY.syncLogs.drawer.noErrorsText}
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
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
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {details.map((err, idx) => (
                          <tr key={`${err.sheetTab}-${err.rowNumber}-${idx}`}>
                            <td className="px-3 py-2 font-mono">{err.sheetTab}</td>
                            <td className="px-3 py-2 font-mono">{err.rowNumber}</td>
                            <td className="px-3 py-2 font-mono">{err.field}</td>
                            <td className="px-3 py-2">{err.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
