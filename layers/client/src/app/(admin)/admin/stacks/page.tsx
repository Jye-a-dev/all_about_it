"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Database,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_COPY } from "@/constants/copy";
import { useDebounce } from "@/hooks/useDebounce";
import {
  archiveAdminStack,
  createAdminStack,
  fetchAdminStacks,
  updateAdminStack,
} from "@/lib/admin-api";
import type {
  CreateTechStackRequest,
  TemplateStatus,
  UpdateTechStackRequest,
} from "@/types/admin";
import type { PaginatedStacksResult, TechStackItem } from "@/types/skills";

const StackFormModal = dynamic(
  () => import("@/components/admin/stack-form-modal"),
  { ssr: false }
);

const STACK_LAYERS = [
  "client",
  "server",
  "ai",
  "mobile",
  "desktop",
  "blockchain",
  "game",
  "cli",
  "extension",
  "iot",
  "devops",
] as const;

const TEMPLATE_STATUSES: readonly TemplateStatus[] = [
  "APPROVED",
  "PENDING_REVIEW",
  "ARCHIVED",
];

export default function AdminStacksPage() {
  const [data, setData] = useState<PaginatedStacksResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 250);
  const [layerFilter, setLayerFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<TemplateStatus | "">("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStack, setEditingStack] = useState<TechStackItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  const loadStacks = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminStacks({
        page,
        limit: 20,
        layer: layerFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setData(res);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.stacks.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, layerFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    let active = true;
    fetchAdminStacks({
      page,
      limit: 20,
      layer: layerFilter || undefined,
      status: statusFilter || undefined,
      search: debouncedSearch || undefined,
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
            : ADMIN_COPY.stacks.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, layerFilter, statusFilter, debouncedSearch]);

  const handleSave = async (
    payload: CreateTechStackRequest | UpdateTechStackRequest,
    id?: string
  ) => {
    setIsSubmitting(true);
    setModalError(null);
    try {
      if (id) {
        await updateAdminStack(id, payload);
      } else {
        await createAdminStack(payload as CreateTechStackRequest);
      }
      setModalOpen(false);
      setEditingStack(null);
      await loadStacks();
    } catch (err) {
      setModalError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.stacks.modal.saveErrorFallback
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async (id: string) => {
    setArchivingId(id);
    try {
      await archiveAdminStack(id);
      await loadStacks();
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.stacks.loadErrorFallback
      );
    } finally {
      setArchivingId(null);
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
              {ADMIN_COPY.stacks.badge}
            </p>
            <div className="mt-2 flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              <Database className="h-5 w-5" />
              <h2>{ADMIN_COPY.stacks.title}</h2>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.stacks.subtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setModalError(null);
              setEditingStack(null);
              setModalOpen(true);
            }}
            className="min-h-[44px] shrink-0 gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>{ADMIN_COPY.stacks.createButton}</span>
          </Button>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder={ADMIN_COPY.stacks.searchPlaceholder}
              aria-label={ADMIN_COPY.stacks.searchAriaLabel}
              className="pl-9"
            />
          </div>

          <select
            value={layerFilter}
            onChange={(e) => {
              setLayerFilter(e.target.value);
              setPage(1);
            }}
            aria-label={ADMIN_COPY.stacks.tableHeaders.layer}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.stacks.layerAllLabel}</option>
            {STACK_LAYERS.map((layer) => (
              <option key={layer} value={layer}>
                {layer}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as TemplateStatus | "");
              setPage(1);
            }}
            aria-label={ADMIN_COPY.stacks.tableHeaders.status}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.stacks.statusAllLabel}</option>
            {TEMPLATE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      </section>

      {isLoading ? (
        <div
          aria-label={ADMIN_COPY.stacks.loadingAriaLabel}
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
                {ADMIN_COPY.stacks.loadErrorTitle}
              </h3>
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadStacks()}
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
            {ADMIN_COPY.stacks.emptyTitle}
          </h3>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            {ADMIN_COPY.stacks.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.name}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.layer}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.language}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.port}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.status}
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {ADMIN_COPY.stacks.tableHeaders.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/60"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.name}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {item.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono uppercase">{item.layer}</td>
                    <td className="px-4 py-3">
                      {item.language ?? ADMIN_COPY.common.emptyValue}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {item.defaultPort ?? ADMIN_COPY.common.emptyValue}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setModalError(null);
                            setEditingStack(item);
                            setModalOpen(true);
                          }}
                          className="min-h-[38px] gap-1"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{ADMIN_COPY.stacks.editLabel}</span>
                        </Button>
                        {item.status !== "ARCHIVED" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={archivingId === item.id}
                            onClick={() => void handleArchive(item.id)}
                            className="min-h-[38px] gap-1 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>
                              {archivingId === item.id
                                ? ADMIN_COPY.stacks.archivingLabel
                                : ADMIN_COPY.stacks.archiveLabel}
                            </span>
                          </Button>
                        ) : null}
                      </div>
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

      {modalOpen ? (
        <StackFormModal
          stack={editingStack}
          isSubmitting={isSubmitting}
          errorMessage={modalError}
          onClose={() => {
            setModalOpen(false);
            setEditingStack(null);
          }}
          onSubmit={handleSave}
        />
      ) : null}
    </div>
  );
}
