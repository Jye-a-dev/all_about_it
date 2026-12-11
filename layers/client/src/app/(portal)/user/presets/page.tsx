"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  Check,
  Copy,
  Eye,
  Pencil,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { PRESETS_COPY } from "@/constants/copy";
import { useDebounce } from "@/hooks/useDebounce";
import { ApiError } from "@/lib/api-client";
import { useWorkbenchStagger } from "@/lib/motion";
import {
  deletePreset,
  fetchMyPresets,
  updatePreset,
  type UpdatePresetRequest,
} from "@/lib/presets-api";
import type { CalculatorScale, PresetRecord } from "@/types/calculator";

const PresetDetailDrawer = dynamic(
  () => import("@/components/presets/preset-detail-drawer"),
  { ssr: false }
);

const PresetEditModal = dynamic(
  () => import("@/components/presets/preset-edit-modal"),
  { ssr: false }
);

const PresetDeleteModal = dynamic(
  () => import("@/components/presets/preset-delete-modal"),
  { ssr: false }
);

const SCALES: readonly CalculatorScale[] = ["Solo", "ĐAMH", "ĐATN", "Start Up"];

function formatPresetError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.statusCode === 403) {
      return PRESETS_COPY.forbiddenError;
    }
    if (err.statusCode === 400 || err.statusCode === 422) {
      return err.message || PRESETS_COPY.validationErrorFallback;
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export default function UserPresetsPage() {
  const containerRef = useRef<HTMLElement>(null);
  const [presets, setPresets] = useState<PresetRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 250);
  const [scaleFilter, setScaleFilter] = useState<CalculatorScale | "">("");

  const [selectedDetail, setSelectedDetail] = useState<PresetRecord | null>(null);
  const [editingPreset, setEditingPreset] = useState<PresetRecord | null>(null);
  const [deletingPreset, setDeletingPreset] = useState<PresetRecord | null>(null);

  const [isMutating, setIsMutating] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCliId, setCopiedCliId] = useState<string | null>(null);

  const loadPresets = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await fetchMyPresets({
        search: debouncedSearch,
        scale: scaleFilter,
      });
      setPresets(items);
    } catch (err) {
      setLoadError(formatPresetError(err, PRESETS_COPY.loadErrorFallback));
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, scaleFilter]);

  useEffect(() => {
    let active = true;
    fetchMyPresets({
      search: debouncedSearch,
      scale: scaleFilter,
    })
      .then((items) => {
        if (!active) return;
        setPresets(items);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(formatPresetError(err, PRESETS_COPY.loadErrorFallback));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, scaleFilter]);

  useWorkbenchStagger(containerRef, "[data-preset-card]", [
    isLoading,
    presets.length,
    scaleFilter,
  ]);

  const handleCopyEnv = async (preset: PresetRecord) => {
    const content = preset.generatedEnv?.trim() || PRESETS_COPY.detailDrawer.noEnvFallback;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(preset.id);
      setTimeout(() => setCopiedId((curr) => (curr === preset.id ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyCli = async (presetId: string) => {
    try {
      await navigator.clipboard.writeText(`${PRESETS_COPY.cliPrefix} ${presetId}`);
      setCopiedCliId(presetId);
      setTimeout(() => setCopiedCliId((curr) => (curr === presetId ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleUpdate = async (id: string, payload: UpdatePresetRequest) => {
    setIsMutating(true);
    setMutationError(null);
    try {
      const updated = await updatePreset(id, payload);
      setPresets((prev) => prev.map((item) => (item.id === id ? updated : item)));
      setEditingPreset(null);
    } catch (err) {
      setMutationError(formatPresetError(err, PRESETS_COPY.validationErrorFallback));
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async (id: string) => {
    setIsMutating(true);
    setMutationError(null);
    try {
      await deletePreset(id);
      setPresets((prev) => prev.filter((item) => item.id !== id));
      setDeletingPreset(null);
    } catch (err) {
      setMutationError(formatPresetError(err, PRESETS_COPY.loadErrorFallback));
    } finally {
      setIsMutating(false);
    }
  };

  const hasFilters = Boolean(searchInput.trim() || scaleFilter);

  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <section ref={containerRef} className="space-y-6">
        <header className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {PRESETS_COPY.badge}
              </p>
              <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                <BookmarkCheck className="h-6 w-6" />
                <h1>{PRESETS_COPY.title}</h1>
              </div>
              <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
                {PRESETS_COPY.description}
              </p>
            </div>
            <Link href="/calculator" className="shrink-0">
              <Button variant="primary" size="md" className="min-h-[44px] gap-2">
                <Calculator className="h-4 w-4" />
                <span>{PRESETS_COPY.ctaLabel}</span>
              </Button>
            </Link>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={PRESETS_COPY.searchPlaceholder}
                aria-label={PRESETS_COPY.searchAriaLabel}
                className="pl-9"
              />
            </div>

            <CustomSelect
              value={scaleFilter}
              onChange={(val) => setScaleFilter(val as CalculatorScale | "")}
              ariaLabel={PRESETS_COPY.scaleFilterAriaLabel}
              placeholder={PRESETS_COPY.allScalesLabel}
              searchable={false}
              options={[
                { value: "", label: PRESETS_COPY.allScalesLabel },
                ...SCALES.map((scale) => ({ value: scale, label: scale })),
              ]}
              className="sm:w-48"
              triggerClassName="min-h-11"
            />
          </div>
        </header>

        {isLoading ? (
          <div
            aria-label={PRESETS_COPY.loadingAriaLabel}
            className="grid gap-4 md:grid-cols-2"
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-52 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60"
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
                <h2 className="text-sm font-semibold text-red-900 dark:text-red-200">
                  {PRESETS_COPY.loadErrorTitle}
                </h2>
                <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                  {loadError}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadPresets()}
                  className="mt-4 min-h-[44px] gap-2"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{PRESETS_COPY.retryLabel}</span>
                </Button>
              </div>
            </div>
          </div>
        ) : presets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {hasFilters ? PRESETS_COPY.filteredEmptyTitle : PRESETS_COPY.emptyTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
              {PRESETS_COPY.emptyDescription}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearchInput("");
                    setScaleFilter("");
                  }}
                  className="min-h-[44px]"
                >
                  {PRESETS_COPY.clearFiltersLabel}
                </Button>
              ) : null}
              <Link href="/calculator">
                <Button variant="primary" className="min-h-[44px] gap-2">
                  <Calculator className="h-4 w-4" />
                  <span>{PRESETS_COPY.ctaLabel}</span>
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {presets.map((preset) => {
              const layers = Object.entries(preset.selectedLayersJson ?? {});
              const cliCommand = `${PRESETS_COPY.cliPrefix} ${preset.id}`;

              return (
                <article
                  key={preset.id}
                  data-preset-card=""
                  className="workbench-card-interactive workbench-spotlight flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                            {preset.scale}
                          </span>
                          {preset.field ? (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              {preset.field}
                            </span>
                          ) : null}
                          {preset.domain ? (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              · {preset.domain}
                            </span>
                          ) : null}
                        </div>
                        <h2 className="mt-2 truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
                          {preset.title}
                        </h2>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {layers.length} {PRESETS_COPY.layersCountLabel}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {layers.slice(0, 6).map(([layer, val]) => (
                        <span
                          key={layer}
                          className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                        >
                          {layer}: {Array.isArray(val) ? val.join("+") : val}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                      <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                        <Terminal className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{cliCommand}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyCli(preset.id)}
                        className="shrink-0 font-mono text-[11px] font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
                      >
                        {copiedCliId === preset.id
                          ? PRESETS_COPY.copiedLabel
                          : PRESETS_COPY.copyCliLabel}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {PRESETS_COPY.updatedAtLabel}:{" "}
                      {new Date(preset.updatedAt).toLocaleDateString("vi-VN")}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleCopyEnv(preset)}
                        className="min-h-[44px] gap-1.5"
                      >
                        {copiedId === preset.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedId === preset.id
                            ? PRESETS_COPY.copiedLabel
                            : PRESETS_COPY.copyEnvLabel}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedDetail(preset)}
                        className="min-h-[44px] gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{PRESETS_COPY.viewDetailsLabel}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMutationError(null);
                          setEditingPreset(preset);
                        }}
                        aria-label={`${PRESETS_COPY.editLabel} ${preset.title}`}
                        className="min-h-[44px] gap-1"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{PRESETS_COPY.editLabel}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMutationError(null);
                          setDeletingPreset(preset);
                        }}
                        aria-label={`${PRESETS_COPY.deleteLabel} ${preset.title}`}
                        className="min-h-[44px] gap-1 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{PRESETS_COPY.deleteLabel}</span>
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selectedDetail ? (
          <PresetDetailDrawer
            preset={selectedDetail}
            onClose={() => setSelectedDetail(null)}
          />
        ) : null}

        {editingPreset ? (
          <PresetEditModal
            preset={editingPreset}
            isSubmitting={isMutating}
            errorMessage={mutationError}
            onClose={() => setEditingPreset(null)}
            onSubmit={handleUpdate}
          />
        ) : null}

        {deletingPreset ? (
          <PresetDeleteModal
            preset={deletingPreset}
            isDeleting={isMutating}
            errorMessage={mutationError}
            onClose={() => setDeletingPreset(null)}
            onConfirm={handleDelete}
          />
        ) : null}
      </section>
    </RoleGuard>
  );
}
