"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Database,
  FileText,
  FlaskConical,
  GitBranch,
  Play,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import {
  DEFAULT_FRAMEWORK_SHEET_TABS,
  type CmsSyncScopeSelection,
} from "@/components/admin/cms-sync-preview-modal";
import { Button } from "@/components/ui/button";
import { ADMIN_COPY } from "@/constants/copy";
import {
  fetchAdminStats,
  fetchAdminSyncLogById,
  fetchAdminSyncSources,
  triggerAdminSync,
  triggerAdminTelemetrySync,
} from "@/lib/admin-api";
import { ApiError } from "@/lib/api-client";
import type {
  AdminDashboardStats,
  CmsValidationErrorDetail,
  SyncExecutionResponse,
  SyncSourcesResponse,
} from "@/types/admin";

const CmsSyncPreviewModal = dynamic(
  () =>
    import("@/components/admin/cms-sync-preview-modal").then(
      (mod) => mod.CmsSyncPreviewModal
    ),
  { ssr: false }
);

function extract422Errors(err: unknown): CmsValidationErrorDetail[] {
  if (!(err instanceof ApiError) || err.statusCode !== 422) {
    return [];
  }
  const data = err.data as { errors?: unknown } | undefined;
  if (!data || !Array.isArray(data.errors)) {
    return [];
  }
  return data.errors.filter(
    (item): item is CmsValidationErrorDetail =>
      Boolean(item) &&
      typeof item === "object" &&
      "sheetTab" in item &&
      "rowNumber" in item &&
      "field" in item &&
      "message" in item
  );
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [syncingMode, setSyncingMode] = useState<"dry" | "live" | null>(null);
  const [isPreviewingInModal, setIsPreviewingInModal] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncExecutionResponse | null>(null);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<CmsValidationErrorDetail[]>([]);
  const [previewResult, setPreviewResult] = useState<SyncExecutionResponse | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [syncProgressMsg, setSyncProgressMsg] = useState<string | null>(null);
  const [syncSources, setSyncSources] = useState<SyncSourcesResponse | null>(null);
  const [isLoadingSources, setIsLoadingSources] = useState(false);
  const [sourcesFallback, setSourcesFallback] = useState(false);
  const [hasCustomizedScope, setHasCustomizedScope] = useState(false);
  const [syncSelection, setSyncSelection] = useState<CmsSyncScopeSelection>({
    sheetTabs: [...DEFAULT_FRAMEWORK_SHEET_TABS],
    driveFolderKeys: ["knowledge", "programming_language"],
    driveFileIds: [],
  });
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [isTelemetrySyncing, setIsTelemetrySyncing] = useState(false);
  const [telemetrySuccessMsg, setTelemetrySuccessMsg] = useState<string | null>(null);
  const [telemetryErrorMsg, setTelemetryErrorMsg] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchAdminStats();
      setStats(data);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.dashboard.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAdminStats()
      .then((data) => {
        if (!active) return;
        setStats(data);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.dashboard.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const ensureSyncSourcesLoaded = useCallback(async () => {
    if (syncSources || isLoadingSources) return;
    setIsLoadingSources(true);
    setSourcesFallback(false);
    try {
      const sources = await fetchAdminSyncSources();
      if (!isMountedRef.current) return;
      setSyncSources(sources);
      if (!hasCustomizedScope && sources.spreadsheet.tabs.length > 0) {
        setSyncSelection((prev) => ({
          ...prev,
          sheetTabs: sources.spreadsheet.tabs.map((t) => t.name),
        }));
      }
    } catch {
      if (!isMountedRef.current) return;
      setSourcesFallback(true);
    } finally {
      if (isMountedRef.current) {
        setIsLoadingSources(false);
      }
    }
  }, [syncSources, isLoadingSources, hasCustomizedScope]);

  const handleOpenScopeModal = () => {
    setIsPreviewModalOpen(true);
    void ensureSyncSourcesLoaded();
  };

  const handlePreviewDiffInModal = async () => {
    setIsPreviewingInModal(true);
    setSyncErrorMsg(null);
    setValidationErrors([]);
    try {
      const result = await triggerAdminSync({
        dryRun: true,
        sheetTabs: syncSelection.sheetTabs,
        driveFolderKeys: syncSelection.driveFolderKeys,
        driveFileIds: syncSelection.driveFileIds,
      });
      if ("versionHash" in result) {
        setPreviewResult(result);
      }
    } catch (err) {
      const details = extract422Errors(err);
      if (details.length > 0) {
        setValidationErrors(details);
        setSyncErrorMsg(ADMIN_COPY.dashboard.sync.error422Title);
      } else {
        setSyncErrorMsg(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.dashboard.sync.errorFallback
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsPreviewingInModal(false);
      }
    }
  };

  const handlePreviewSync = async (mode: "dry" | "live") => {
    setSyncingMode(mode);
    setSyncResult(null);
    setSyncErrorMsg(null);
    setValidationErrors([]);
    setPreviewResult(null);
    void ensureSyncSourcesLoaded();

    try {
      const result = await triggerAdminSync({
        dryRun: true,
        sheetTabs: syncSelection.sheetTabs,
        driveFolderKeys: syncSelection.driveFolderKeys,
        driveFileIds: syncSelection.driveFileIds,
      });
      if ("versionHash" in result) {
        setPreviewResult(result);
        if (mode === "dry") {
          setSyncResult(result);
        }
        setIsPreviewModalOpen(true);
      }
    } catch (err) {
      const details = extract422Errors(err);
      if (details.length > 0) {
        setValidationErrors(details);
        setSyncErrorMsg(ADMIN_COPY.dashboard.sync.error422Title);
        setIsPreviewModalOpen(true);
      } else {
        setSyncErrorMsg(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.dashboard.sync.errorFallback
        );
      }
    } finally {
      setSyncingMode(null);
    }
  };

  const handleConfirmLiveSync = async () => {
    setSyncingMode("live");
    setSyncErrorMsg(null);
    setValidationErrors([]);
    setSyncProgressMsg(
      "Đang đồng bộ dữ liệu từ Google Sheets & Drive vào hệ thống..."
    );

    try {
      const result = await triggerAdminSync({
        dryRun: false,
        sheetTabs: syncSelection.sheetTabs,
        driveFolderKeys: syncSelection.driveFolderKeys,
        driveFileIds: syncSelection.driveFileIds,
      });

      if ("syncLogId" in result) {
        const maxAttempts = 80; // 80 * 1.5s = 120s
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
          if (!isMountedRef.current) return;

          const log = await fetchAdminSyncLogById(result.syncLogId);
          if (log.status === "SUCCESS") {
            setSyncResult({
              versionHash: log.versionHash ?? log.snapshot?.versionHash ?? "",
              snapshotId: log.snapshot?.id ?? null,
              recordsProcessed: log.recordsProcessed,
              durationMs: log.durationMs ?? 0,
              dryRun: false,
            });
            setIsPreviewModalOpen(false);
            await loadStats();
            return;
          }

          if (log.status === "FAILED") {
            const rawDetails = log.errorDetailsJson;
            if (Array.isArray(rawDetails)) {
              const details = rawDetails.filter(
                (item): item is CmsValidationErrorDetail =>
                  Boolean(item) &&
                  typeof item === "object" &&
                  "sheetTab" in item &&
                  "rowNumber" in item &&
                  "field" in item &&
                  "message" in item
              );
              if (details.length > 0) {
                setValidationErrors(details);
                setSyncErrorMsg(ADMIN_COPY.dashboard.sync.error422Title);
                return;
              }
            }
            const detailMessage =
              rawDetails &&
              !Array.isArray(rawDetails) &&
              typeof rawDetails.message === "string"
                ? rawDetails.message
                : log.errorMessage || ADMIN_COPY.dashboard.sync.errorFallback;
            setSyncErrorMsg(detailMessage);
            return;
          }
        }

        setSyncErrorMsg(
          "Quá thời gian chờ đồng bộ (120s). Vui lòng kiểm tra trạng thái tại Nhật ký Đồng bộ."
        );
        return;
      }

      if ("versionHash" in result) {
        setSyncResult(result);
      }
      setIsPreviewModalOpen(false);
      await loadStats();
    } catch (err) {
      const details = extract422Errors(err);
      if (details.length > 0) {
        setValidationErrors(details);
        setSyncErrorMsg(ADMIN_COPY.dashboard.sync.error422Title);
      } else {
        setSyncErrorMsg(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.dashboard.sync.errorFallback
        );
      }
    } finally {
      if (isMountedRef.current) {
        setSyncProgressMsg(null);
        setSyncingMode(null);
      }
    }
  };

  const handleTelemetrySync = async () => {
    setIsTelemetrySyncing(true);
    setTelemetrySuccessMsg(null);
    setTelemetryErrorMsg(null);
    try {
      const res = await triggerAdminTelemetrySync();
      const updatedSuffix =
        typeof res.updated === "number" ? ` (${res.updated} TechStack)` : "";
      setTelemetrySuccessMsg(
        res.message || `${ADMIN_COPY.dashboard.telemetry.successTitle}${updatedSuffix}`
      );
      await loadStats();
    } catch (err) {
      setTelemetryErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.dashboard.telemetry.errorFallback
      );
    } finally {
      setIsTelemetrySyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{ADMIN_COPY.dashboard.badge}</span>
            </div>
            <h2 className="mt-3 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {ADMIN_COPY.dashboard.title}
            </h2>
            <p className="mt-1.5 max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.dashboard.subtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadStats()}
            disabled={isLoading}
            className="min-h-11 shrink-0 gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{ADMIN_COPY.common.refreshLabel}</span>
          </Button>
        </div>
      </section>

      {isLoading ? (
        <div
          aria-label={ADMIN_COPY.dashboard.loadingAriaLabel}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60"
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
                {ADMIN_COPY.dashboard.loadErrorTitle}
              </h3>
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadStats()}
                className="mt-3 min-h-11 gap-2"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{ADMIN_COPY.common.retryLabel}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="workbench-card-interactive rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>{ADMIN_COPY.dashboard.stats.users}</span>
                <Users className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {stats.totalUsers}
              </p>
            </div>

            <div className="workbench-card-interactive rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>{ADMIN_COPY.dashboard.stats.presets}</span>
                <BookmarkCheck className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {stats.totalPresets}
              </p>
            </div>

            <div className="workbench-card-interactive rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>{ADMIN_COPY.dashboard.stats.stacks}</span>
                <Database className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {stats.activeTechStacks}
              </p>
            </div>

            <div className="workbench-card-interactive rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <span>{ADMIN_COPY.dashboard.stats.chunks}</span>
                <FileText className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {stats.totalKnowledgeChunks}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {stats.totalSkillNodes} {ADMIN_COPY.dashboard.stats.skillNodes}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <GitBranch className="h-4 w-4" />
                <span>{ADMIN_COPY.dashboard.stats.registryHash}</span>
              </div>
              <p className="mt-2 truncate font-mono text-xs text-zinc-900 dark:text-zinc-100">
                {stats.activeRegistryVersionHash ?? ADMIN_COPY.common.emptyValue}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {ADMIN_COPY.dashboard.stats.lastSync}
              </p>
              {stats.lastSync ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {stats.lastSync.status}
                  </span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300">
                    {stats.lastSync.source}
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">
                    · {stats.lastSync.recordsProcessed}{" "}
                    {ADMIN_COPY.dashboard.sync.recordsLabel}
                  </span>
                </div>
              ) : (
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                  {ADMIN_COPY.dashboard.stats.neverSynced}
                </p>
              )}
            </div>
          </div>
        </>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {ADMIN_COPY.dashboard.sync.heading}
        </h3>
        <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          {ADMIN_COPY.dashboard.sync.readonlyNotice}
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <p className="font-medium text-zinc-700 dark:text-zinc-300">
              {ADMIN_COPY.dashboard.sync.sourceLabel}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
              <span className="rounded bg-zinc-200/70 px-2 py-0.5 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                {syncSelection.sheetTabs.length} {ADMIN_COPY.dashboard.sync.scopeSelectedTabsLabel}
              </span>
              <span className="rounded bg-zinc-200/70 px-2 py-0.5 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                {syncSelection.driveFolderKeys.length}{" "}
                {ADMIN_COPY.dashboard.sync.scopeSelectedFoldersLabel}
              </span>
              {syncSelection.driveFileIds.length > 0 ? (
                <span className="rounded bg-zinc-200/70 px-2 py-0.5 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                  {syncSelection.driveFileIds.length}{" "}
                  {ADMIN_COPY.dashboard.sync.scopeSelectedFilesLabel}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={syncingMode !== null}
              onClick={handleOpenScopeModal}
              className="min-h-11 gap-2"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>{ADMIN_COPY.dashboard.sync.configureScopeButton}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={
                syncingMode !== null ||
                (syncSelection.sheetTabs.length === 0 &&
                  syncSelection.driveFolderKeys.length === 0 &&
                  syncSelection.driveFileIds.length === 0)
              }
              onClick={() => void handlePreviewSync("dry")}
              className="min-h-11 gap-2"
            >
              <FlaskConical className="h-4 w-4" />
              <span>
                {syncingMode === "dry"
                  ? ADMIN_COPY.dashboard.sync.dryRunRunning
                  : ADMIN_COPY.dashboard.sync.dryRunButton}
              </span>
            </Button>

            <Button
              type="button"
              variant="primary"
              disabled={
                syncingMode !== null ||
                (syncSelection.sheetTabs.length === 0 &&
                  syncSelection.driveFolderKeys.length === 0 &&
                  syncSelection.driveFileIds.length === 0)
              }
              onClick={() => void handlePreviewSync("live")}
              className="min-h-11 gap-2"
            >
              <Play className="h-4 w-4" />
              <span>
                {syncingMode === "live"
                  ? ADMIN_COPY.dashboard.sync.syncNowRunning
                  : ADMIN_COPY.dashboard.sync.syncNowButton}
              </span>
            </Button>
          </div>
        </div>

        {syncResult ? (
          <div
            role="status"
            className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {syncResult.dryRun
                  ? ADMIN_COPY.dashboard.sync.dryRunSuccessTitle
                  : ADMIN_COPY.dashboard.sync.successTitle}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs text-emerald-800 dark:text-emerald-300">
              <span>
                {ADMIN_COPY.dashboard.sync.recordsLabel}: {syncResult.recordsProcessed}
              </span>
              <span>
                {ADMIN_COPY.dashboard.sync.durationLabel}: {syncResult.durationMs}ms
              </span>
              <span className="truncate">
                {ADMIN_COPY.dashboard.sync.hashLabel}: {syncResult.versionHash}
              </span>
            </div>
          </div>
        ) : null}

        {syncErrorMsg ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/40"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                  {syncErrorMsg}
                </p>
                {validationErrors.length > 0 ? (
                  <>
                    <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                      {ADMIN_COPY.dashboard.sync.error422Subtitle}
                    </p>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-red-200 bg-white dark:border-red-900/60 dark:bg-zinc-950">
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
                  </>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {ADMIN_COPY.dashboard.telemetry.heading}
            </h3>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.dashboard.telemetry.description}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={isTelemetrySyncing}
            onClick={() => void handleTelemetrySync()}
            className="min-h-11 shrink-0 gap-2"
          >
            <GitBranch className="h-4 w-4" />
            <span>
              {isTelemetrySyncing
                ? ADMIN_COPY.dashboard.telemetry.runningButton
                : ADMIN_COPY.dashboard.telemetry.triggerButton}
            </span>
          </Button>
        </div>

        {telemetrySuccessMsg ? (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{telemetrySuccessMsg}</span>
          </div>
        ) : null}

        {telemetryErrorMsg ? (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs font-medium text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{telemetryErrorMsg}</span>
          </div>
        ) : null}
      </section>
      <CmsSyncPreviewModal
        isOpen={isPreviewModalOpen}
        previewResult={previewResult}
        validationErrors={validationErrors}
        isConfirming={syncingMode === "live"}
        isPreviewing={isPreviewingInModal}
        syncProgressMessage={syncProgressMsg}
        syncErrorMessage={syncErrorMsg}
        sources={syncSources}
        isLoadingSources={isLoadingSources}
        sourcesFallback={sourcesFallback}
        selection={syncSelection}
        onSelectionChange={(next) => {
          setHasCustomizedScope(true);
          setSyncSelection(next);
        }}
        onPreviewDiff={() => void handlePreviewDiffInModal()}
        onConfirm={() => void handleConfirmLiveSync()}
        onClose={() => setIsPreviewModalOpen(false)}
      />
    </div>
  );
}
