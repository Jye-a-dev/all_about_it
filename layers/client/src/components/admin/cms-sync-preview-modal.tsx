"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_COPY } from "@/constants/copy";
import type {
  CmsValidationErrorDetail,
  DriveFolderKey,
  SyncExecutionResponse,
  SyncSourcesResponse,
} from "@/types/admin";

export const DEFAULT_FRAMEWORK_SHEET_TABS = [
  "Tutorial",
  "Note",
  "Combination",
  "Calculator",
  "Client",
  "Server",
  "CLI",
  "Extension",
  "AI",
  "Desktop",
  "Mobile",
  "Blockchain",
  "Game",
  "IoT",
  "DevOps",
] as const;

export const DEFAULT_DRIVE_FOLDERS: SyncSourcesResponse["drive"]["folders"] = [
  { key: "knowledge", id: "", name: "Knowledge", files: [] },
  { key: "programming_language", id: "", name: "Programming_Language", files: [] },
];

export interface CmsSyncScopeSelection {
  sheetTabs: string[];
  driveFolderKeys: DriveFolderKey[];
  driveFileIds: string[];
}

export interface CmsSyncPreviewModalProps {
  isOpen: boolean;
  previewResult: SyncExecutionResponse | null;
  validationErrors: CmsValidationErrorDetail[];
  isConfirming: boolean;
  isPreviewing?: boolean;
  syncProgressMessage?: string | null;
  syncErrorMessage?: string | null;
  sources: SyncSourcesResponse | null;
  isLoadingSources?: boolean;
  sourcesFallback?: boolean;
  selection: CmsSyncScopeSelection;
  onSelectionChange: (next: CmsSyncScopeSelection) => void;
  onPreviewDiff: () => void;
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
  isPreviewing = false,
  syncProgressMessage,
  syncErrorMessage,
  sources,
  isLoadingSources = false,
  sourcesFallback = false,
  selection,
  onSelectionChange,
  onPreviewDiff,
  onConfirm,
  onClose,
}: CmsSyncPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<DiffTab>("added");
  const [filterQuery, setFilterQuery] = useState("");
  const [expandedFolders, setExpandedFolders] = useState<Record<DriveFolderKey, boolean>>({
    knowledge: true,
    programming_language: true,
  });

  const availableTabs = useMemo(() => {
    const tabs = sources?.spreadsheet.tabs ?? [];
    if (tabs.length > 0) {
      return tabs.map((t) => t.name);
    }
    return [...DEFAULT_FRAMEWORK_SHEET_TABS];
  }, [sources]);

  const driveFolders = useMemo(() => {
    const folders = sources?.drive.folders ?? [];
    return folders.length > 0 ? folders : DEFAULT_DRIVE_FOLDERS;
  }, [sources]);

  const normalizedFilter = filterQuery.trim().toLowerCase();

  const filteredTabs = useMemo(() => {
    if (!normalizedFilter) return availableTabs;
    return availableTabs.filter((tab) =>
      tab.toLowerCase().includes(normalizedFilter)
    );
  }, [availableTabs, normalizedFilter]);

  if (!isOpen) return null;

  const hasErrors = validationErrors.length > 0;
  const hasSelection =
    selection.sheetTabs.length > 0 ||
    selection.driveFolderKeys.length > 0 ||
    selection.driveFileIds.length > 0;

  const diff = previewResult?.diff;
  const summary = diff?.summary ?? {
    addedCount: 0,
    changedCount: 0,
    removedCount: 0,
    unchangedCount: 0,
  };
  const copy = ADMIN_COPY.dashboard.sync.diffModal;
  const isBusy = isConfirming || isPreviewing;

  const toggleSheetTab = (tabName: string) => {
    const exists = selection.sheetTabs.includes(tabName);
    const nextTabs = exists
      ? selection.sheetTabs.filter((t) => t !== tabName)
      : [...selection.sheetTabs, tabName];
    onSelectionChange({
      ...selection,
      sheetTabs: nextTabs,
    });
  };

  const toggleDriveFolder = (folderKey: DriveFolderKey) => {
    const folder = driveFolders.find((f) => f.key === folderKey);
    const folderFileIds = new Set((folder?.files ?? []).map((f) => f.id));
    const isFolderSelected = selection.driveFolderKeys.includes(folderKey);

    if (isFolderSelected) {
      onSelectionChange({
        ...selection,
        driveFolderKeys: selection.driveFolderKeys.filter((k) => k !== folderKey),
        driveFileIds: selection.driveFileIds.filter((id) => !folderFileIds.has(id)),
      });
    } else {
      onSelectionChange({
        ...selection,
        driveFolderKeys: [...selection.driveFolderKeys, folderKey],
        driveFileIds: selection.driveFileIds.filter((id) => !folderFileIds.has(id)),
      });
    }
  };

  const toggleDriveFile = (folderKey: DriveFolderKey, fileId: string) => {
    const folder = driveFolders.find((f) => f.key === folderKey);
    const allFolderFileIds = (folder?.files ?? []).map((f) => f.id);
    const isFolderSelected = selection.driveFolderKeys.includes(folderKey);

    if (isFolderSelected) {
      // Unchecking a single file inside a fully-selected folder converts the folder
      // selection into explicit file IDs for the remaining files.
      const remainingFolderFiles = allFolderFileIds.filter((id) => id !== fileId);
      const otherFileIds = selection.driveFileIds.filter(
        (id) => !allFolderFileIds.includes(id)
      );
      onSelectionChange({
        ...selection,
        driveFolderKeys: selection.driveFolderKeys.filter((k) => k !== folderKey),
        driveFileIds: [...otherFileIds, ...remainingFolderFiles],
      });
      return;
    }

    const exists = selection.driveFileIds.includes(fileId);
    const nextFileIds = exists
      ? selection.driveFileIds.filter((id) => id !== fileId)
      : [...selection.driveFileIds, fileId];

    // If all files in this folder are now checked, promote to folder-level selection.
    if (
      allFolderFileIds.length > 0 &&
      allFolderFileIds.every((id) => nextFileIds.includes(id))
    ) {
      const folderSet = new Set(allFolderFileIds);
      onSelectionChange({
        ...selection,
        driveFolderKeys: [...selection.driveFolderKeys, folderKey],
        driveFileIds: nextFileIds.filter((id) => !folderSet.has(id)),
      });
      return;
    }

    onSelectionChange({
      ...selection,
      driveFileIds: nextFileIds,
    });
  };

  const handleSelectAll = () => {
    onSelectionChange({
      sheetTabs: [...availableTabs],
      driveFolderKeys: driveFolders.map((f) => f.key),
      driveFileIds: [],
    });
  };

  const handleClearAll = () => {
    onSelectionChange({
      sheetTabs: [],
      driveFolderKeys: [],
      driveFileIds: [],
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-sync-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
    >
      <div className="workbench-drawer-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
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
            disabled={isBusy}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Scope Selector: Google Sheets tabs + Google Drive folders/files */}
          <section className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {copy.scopeHeading}
                </h4>
                {sourcesFallback ? (
                  <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                    {copy.sourcesFallbackNotice}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectAll}
                  disabled={isBusy}
                  className="h-8 px-2.5 text-xs"
                >
                  {copy.selectAllButton}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearAll}
                  disabled={isBusy}
                  className="h-8 px-2.5 text-xs"
                >
                  {copy.clearAllButton}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={onPreviewDiff}
                  disabled={!hasSelection || isBusy}
                  className="h-8 gap-1.5 px-3 text-xs"
                >
                  {isPreviewing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isPreviewing ? copy.previewingDiffButton : copy.previewDiffButton}
                  </span>
                </Button>
              </div>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-400" />
              <Input
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={copy.scopeFilterPlaceholder}
                aria-label={copy.scopeFilterPlaceholder}
                className="h-9 bg-white pl-8 text-xs dark:bg-zinc-900"
              />
            </div>

            {isLoadingSources ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{copy.loadingSourcesLabel}</span>
              </div>
            ) : null}

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {/* Group 1: Google Sheets */}
              <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{copy.sheetsGroupTitle}</span>
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {selection.sheetTabs.length}/{availableTabs.length}
                  </span>
                </div>
                <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                  {filteredTabs.map((tab) => {
                    const checked = selection.sheetTabs.includes(tab);
                    return (
                      <label
                        key={tab}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200/80 px-2 py-1.5 text-xs text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSheetTab(tab)}
                          disabled={isBusy}
                          className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500"
                        />
                        <span className="truncate font-mono text-[11px]">{tab}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Group 2: Google Drive */}
              <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{copy.driveGroupTitle}</span>
                  </span>
                </div>
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {driveFolders.map((folder) => {
                    const isFolderChecked = selection.driveFolderKeys.includes(
                      folder.key
                    );
                    const isExpanded = expandedFolders[folder.key];
                    const matchingFiles = normalizedFilter
                      ? folder.files.filter((f) =>
                          f.name.toLowerCase().includes(normalizedFilter)
                        )
                      : folder.files;

                    return (
                      <div
                        key={folder.key}
                        className="rounded-md border border-zinc-200/80 p-2 dark:border-zinc-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex flex-1 cursor-pointer items-center gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            <input
                              type="checkbox"
                              checked={isFolderChecked}
                              onChange={() => toggleDriveFolder(folder.key)}
                              disabled={isBusy}
                              className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500"
                            />
                            <span className="font-mono text-[11px]">{folder.name}</span>
                            {isFolderChecked ? (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                {copy.fullFolderBadge}
                              </span>
                            ) : null}
                          </label>
                          <button
                            type="button"
                            aria-label={
                              isExpanded
                                ? `${copy.collapseFolderLabel} ${folder.name}`
                                : `${copy.expandFolderLabel} ${folder.name}`
                            }
                            onClick={() =>
                              setExpandedFolders((prev) => ({
                                ...prev,
                                [folder.key]: !prev[folder.key],
                              }))
                            }
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        {isExpanded ? (
                          <div className="mt-1.5 space-y-1 pl-5">
                            {matchingFiles.length > 0 ? (
                              matchingFiles.map((file) => {
                                const fileChecked =
                                  isFolderChecked ||
                                  selection.driveFileIds.includes(file.id);
                                return (
                                  <label
                                    key={file.id}
                                    className="flex cursor-pointer items-center gap-2 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-300"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={fileChecked}
                                      onChange={() =>
                                        toggleDriveFile(folder.key, file.id)
                                      }
                                      disabled={isBusy}
                                      className="h-3 w-3 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500"
                                    />
                                    <span className="truncate font-mono">
                                      {file.name}
                                    </span>
                                  </label>
                                );
                              })
                            ) : (
                              <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                {copy.emptyDriveFilesLabel}
                              </p>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {!hasSelection ? (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.emptySelectionWarning}</span>
              </div>
            ) : null}
          </section>

          {isConfirming && syncProgressMessage ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-600 dark:text-zinc-300" />
              <span>{syncProgressMessage}</span>
            </div>
          ) : null}

          {!hasErrors && syncErrorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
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
            disabled={isBusy}
            className="min-h-11"
          >
            {copy.cancelButton}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onConfirm}
            disabled={!hasSelection || hasErrors || isBusy}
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
