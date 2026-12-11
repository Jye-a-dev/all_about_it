"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Database,
  FileEdit,
  Lock,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_COPY } from "@/constants/copy";
import { useDebounce } from "@/hooks/useDebounce";
import { fetchAdminStacks, updateAdminStackDetail } from "@/lib/admin-api";
import type { UpdateStackDetailRequest } from "@/types/admin";
import type { PaginatedStacksResult, TechStackItem } from "@/types/skills";

const StackDetailDrawer = dynamic(
  () => import("@/components/admin/stack-detail-drawer"),
  { ssr: false }
);

const STACK_LAYERS = [
  "client",
  "server",
  "ai",
  "mobile",
  "desktop",
  "blockchain",
  "cli",
  "extension",
  "game",
  "iot",
  "devops",
] as const;

type DetailStatusFilter = "" | "has_detail" | "missing_detail";

function hasStackDetail(item: TechStackItem): boolean {
  return Boolean(
    item.architectureOverview?.trim() ||
      item.whenToUse?.trim() ||
      item.whenToAvoid?.trim() ||
      item.detailNotes?.trim()
  );
}

export default function AdminStacksPage() {
  const searchParams = useSearchParams();
  const targetStackSlug = searchParams?.get("stack") ?? "";

  const [data, setData] = useState<PaginatedStacksResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 250);
  const [layerFilter, setLayerFilter] = useState("");
  const [detailFilter, setDetailFilter] = useState<DetailStatusFilter>("");
  const [page, setPage] = useState(1);

  const [editingStack, setEditingStack] = useState<TechStackItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const loadStacks = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminStacks({
        page,
        limit: 50,
        layer: layerFilter || undefined,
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
  }, [page, layerFilter, debouncedSearch]);

  useEffect(() => {
    let active = true;
    fetchAdminStacks({
      page,
      limit: 50,
      layer: layerFilter || undefined,
      search: debouncedSearch || undefined,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoadError(null);
        if (targetStackSlug && res.items.length > 0) {
          const matched = res.items.find(
            (item) => item.slug.toLowerCase() === targetStackSlug.toLowerCase()
          );
          if (matched) {
            setEditingStack(matched);
          }
        }
      })
      .catch((err: unknown) => {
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
  }, [page, layerFilter, debouncedSearch, targetStackSlug]);

  const handleSaveDetail = async (
    id: string,
    payload: UpdateStackDetailRequest
  ) => {
    setIsSubmitting(true);
    setDrawerError(null);
    try {
      await updateAdminStackDetail(id, payload);
      setEditingStack(null);
      await loadStacks();
    } catch (err) {
      setDrawerError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.stacks.modal.saveErrorFallback
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const items = useMemo(() => {
    const raw = data?.items ?? [];
    if (detailFilter === "has_detail") {
      return raw.filter(hasStackDetail);
    }
    if (detailFilter === "missing_detail") {
      return raw.filter((item) => !hasStackDetail(item));
    }
    return raw;
  }, [data, detailFilter]);

  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <section className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {ADMIN_COPY.stacks.badge}
          </p>
          <div className="flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
            <Database className="h-5 w-5" />
            <h2>{ADMIN_COPY.stacks.title}</h2>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p>
              Danh mục Framework gốc (Tên, Tầng, Ngôn ngữ, Port, Repo URL) được
              đồng bộ 1 chiều từ Google Sheets. Tại đây Admin biên tập nội dung
              chi tiết hiển thị cho người dùng.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder={ADMIN_COPY.stacks.searchPlaceholder}
              aria-label={ADMIN_COPY.stacks.searchAriaLabel}
              className="min-h-11 pl-9"
            />
          </div>

          <select
            value={layerFilter}
            onChange={(e) => {
              setLayerFilter(e.target.value);
              setPage(1);
            }}
            aria-label={ADMIN_COPY.stacks.tableHeaders.layer}
            className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.stacks.layerAllLabel}</option>
            {STACK_LAYERS.map((layer) => (
              <option key={layer} value={layer}>
                {layer}
              </option>
            ))}
          </select>

          <select
            value={detailFilter}
            onChange={(e) =>
              setDetailFilter(e.target.value as DetailStatusFilter)
            }
            aria-label="Trạng thái chi tiết"
            className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">Tất cả trạng thái chi tiết</option>
            <option value="has_detail">Đã có chi tiết</option>
            <option value="missing_detail">Chưa có chi tiết</option>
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
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                {loadError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadStacks()}
                className="mt-3 min-h-11 gap-2"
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
                  <th className="px-4 py-3 font-semibold">Tên Framework</th>
                  <th className="px-4 py-3 font-semibold">Tầng kiến trúc</th>
                  <th className="px-4 py-3 font-semibold">Ngôn ngữ</th>
                  <th className="px-4 py-3 font-semibold">Port mặc định</th>
                  <th className="px-4 py-3 font-semibold">Repo URL</th>
                  <th className="px-4 py-3 font-semibold">
                    Trạng thái chi tiết
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {items.map((item, index) => {
                  const rowKey =
                    item.id ||
                    item.slug ||
                    `${item.layer ?? "stack"}-${item.name ?? "item"}-${index}`;
                  const detailed = hasStackDetail(item);
                  return (
                    <tr
                      key={rowKey}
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
                      <td className="px-4 py-3 font-mono uppercase">
                        {item.layer}
                      </td>
                      <td className="px-4 py-3">
                        {item.language ?? ADMIN_COPY.common.emptyValue}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {item.defaultPort ?? ADMIN_COPY.common.emptyValue}
                      </td>
                      <td className="max-w-50 truncate px-4 py-3 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {item.repoUrl ?? "Chưa gắn repo"}
                      </td>
                      <td className="px-4 py-3">
                        {detailed ? (
                          <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Đã có chi tiết
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            Chưa bổ sung chi tiết
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDrawerError(null);
                            setEditingStack(item);
                          }}
                          className="min-h-11 gap-1.5"
                        >
                          <FileEdit className="h-3.5 w-3.5" />
                          <span>CRUD Chi tiết</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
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
                  className="min-h-11"
                >
                  {ADMIN_COPY.common.prevPage}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-11"
                >
                  {ADMIN_COPY.common.nextPage}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {editingStack ? (
        <StackDetailDrawer
          key={editingStack.id}
          stack={editingStack}
          isSubmitting={isSubmitting}
          errorMessage={drawerError}
          onClose={() => setEditingStack(null)}
          onSave={handleSaveDetail}
        />
      ) : null}
    </div>
  );
}
