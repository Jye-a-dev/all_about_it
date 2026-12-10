"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Eye, History, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_COPY } from "@/constants/copy";
import { fetchAdminSyncLogById, fetchAdminSyncLogs } from "@/lib/admin-api";
import type {
  PaginatedSyncLogsResult,
  SyncLogRecord,
  SyncSource,
  SyncStatus,
} from "@/types/admin";

const SyncLogDetailDrawer = dynamic(
  () => import("@/components/admin/sync-log-detail-drawer"),
  { ssr: false }
);

const SYNC_SOURCES: readonly SyncSource[] = [
  "GOOGLE_SHEETS",
  "GOOGLE_DRIVE",
  "GITHUB_TELEMETRY",
];

const SYNC_STATUSES: readonly SyncStatus[] = ["SUCCESS", "FAILED", "ROLLED_BACK"];

export default function AdminSyncLogsPage() {
  const [data, setData] = useState<PaginatedSyncLogsResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sourceFilter, setSourceFilter] = useState<SyncSource | "">("");
  const [statusFilter, setStatusFilter] = useState<SyncStatus | "">("");
  const [page, setPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<SyncLogRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminSyncLogs({
        page,
        limit: 20,
        source: sourceFilter || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.syncLogs.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, sourceFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    fetchAdminSyncLogs({
      page,
      limit: 20,
      source: sourceFilter || undefined,
      status: statusFilter || undefined,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.syncLogs.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, sourceFilter, statusFilter]);

  const handleInspect = async (logId: string) => {
    setDrawerOpen(true);
    setSelectedLog(null);
    setDrawerLoading(true);
    setDrawerError(null);
    try {
      const detail = await fetchAdminSyncLogById(logId);
      setSelectedLog(detail);
    } catch (err) {
      setDrawerError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.syncLogs.drawer.loadErrorFallback
      );
    } finally {
      setDrawerLoading(false);
    }
  };

  const items = data?.items ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <section className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {ADMIN_COPY.syncLogs.badge}
            </p>
            <div className="mt-2 flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              <History className="h-5 w-5" />
              <h2>{ADMIN_COPY.syncLogs.title}</h2>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.syncLogs.subtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadLogs()}
            disabled={isLoading}
            className="min-h-[44px] shrink-0 gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{ADMIN_COPY.common.refreshLabel}</span>
          </Button>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as SyncSource | "");
              setPage(1);
            }}
            aria-label={ADMIN_COPY.syncLogs.tableHeaders.source}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.syncLogs.sourceAllLabel}</option>
            {SYNC_SOURCES.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as SyncStatus | "");
              setPage(1);
            }}
            aria-label={ADMIN_COPY.syncLogs.tableHeaders.status}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.syncLogs.statusAllLabel}</option>
            {SYNC_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      </section>

      {isLoading ? (
        <div
          aria-label={ADMIN_COPY.syncLogs.loadingAriaLabel}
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
                {ADMIN_COPY.syncLogs.loadErrorTitle}
              </h3>
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadLogs()}
                className="mt-3 min-h-[44px] gap-2"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{ADMIN_COPY.common.retryLabel}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {ADMIN_COPY.syncLogs.emptyTitle}
          </h3>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            {ADMIN_COPY.syncLogs.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.time}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.source}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.status}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.records}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.duration}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.triggeredBy}
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {ADMIN_COPY.syncLogs.tableHeaders.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {items.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/60"
                  >
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3 font-mono">{log.source}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          log.status === "SUCCESS"
                            ? "rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "rounded border border-red-300 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                        }
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{log.recordsProcessed}</td>
                    <td className="px-4 py-3 font-mono">
                      {log.durationMs != null
                        ? `${log.durationMs}ms`
                        : ADMIN_COPY.common.emptyValue}
                    </td>
                    <td className="px-4 py-3">
                      {log.triggeredBy?.username ?? ADMIN_COPY.common.emptyValue}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleInspect(log.id)}
                        className="min-h-[38px] gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{ADMIN_COPY.syncLogs.inspectButton}</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400">
                {ADMIN_COPY.common.pagePrefix} {meta.page} / {meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[38px]"
                >
                  {ADMIN_COPY.common.prevPage}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[38px]"
                >
                  {ADMIN_COPY.common.nextPage}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {drawerOpen ? (
        <SyncLogDetailDrawer
          log={selectedLog}
          isLoading={drawerLoading}
          errorMessage={drawerError}
          onClose={() => {
            setDrawerOpen(false);
            setSelectedLog(null);
          }}
        />
      ) : null}
    </div>
  );
}
