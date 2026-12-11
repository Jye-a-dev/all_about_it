"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  Code2,
  Layers,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { FRAMEWORK_COPY } from "@/constants/copy";
import { useWorkbenchSpotlight } from "@/hooks/use-workbench-spotlight";
import { useWorkbenchStagger } from "@/lib/motion";
import { fetchAllTechStacks } from "@/lib/skills-api";
import type { TechStackItem } from "@/types/skills";
import { cn } from "@/utils/cn";

const FrameworkDetailDrawer = dynamic(
  () => import("@/components/framework/framework-detail-drawer"),
  { ssr: false }
);

const LAYER_TABS = [
  { id: "ALL", label: FRAMEWORK_COPY.layers.all },
  { id: "client", label: FRAMEWORK_COPY.layers.client },
  { id: "server", label: FRAMEWORK_COPY.layers.server },
  { id: "ai", label: FRAMEWORK_COPY.layers.ai },
  { id: "mobile", label: FRAMEWORK_COPY.layers.mobile },
  { id: "desktop", label: FRAMEWORK_COPY.layers.desktop },
  { id: "blockchain", label: FRAMEWORK_COPY.layers.blockchain },
  { id: "cli", label: FRAMEWORK_COPY.layers.cli },
  { id: "extension", label: FRAMEWORK_COPY.layers.extension },
  { id: "game", label: FRAMEWORK_COPY.layers.game },
  { id: "iot", label: FRAMEWORK_COPY.layers.iot },
  { id: "devops", label: FRAMEWORK_COPY.layers.devops },
] as const;

const SCALE_FILTERS = ["Solo", "ĐAMH", "ĐATN", "Start Up"] as const;

function FrameworkCard({
  stack,
  onSelect,
}: {
  stack: TechStackItem;
  onSelect: (item: TechStackItem) => void;
}) {
  const spotlightRef = useWorkbenchSpotlight<HTMLButtonElement>();

  return (
    <button
      ref={spotlightRef}
      type="button"
      data-framework-card=""
      onClick={() => onSelect(stack)}
      className="workbench-card-interactive workbench-spotlight flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 text-left shadow-xs hover:border-zinc-300 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 dark:focus-visible:ring-zinc-100"
    >
      <div className="w-full space-y-3">
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            {stack.layer}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            {stack.ratingScore.toLocaleString("en-US")}
          </span>
        </div>

        <div>
          <h2 className="truncate text-base font-semibold text-zinc-950 dark:text-zinc-50">
            {stack.name}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
            <Code2 className="h-3.5 w-3.5 shrink-0" />
            <span>{stack.language ?? "Multi-language"}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <div className="flex flex-wrap gap-1">
          {stack.scaleTags.slice(0, 3).map((tag, tagIdx) => (
            <span
              key={`${stack.id || stack.slug}-${tag}-${tagIdx}`}
              className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
            >
              {tag}
            </span>
          ))}
        </div>
        {stack.defaultPort ? (
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            :{stack.defaultPort}
          </span>
        ) : null}
      </div>
    </button>
  );
}

export default function FrameworkPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stacks, setStacks] = useState<TechStackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedLayer, setSelectedLayer] = useState<string>("ALL");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("");
  const [selectedScale, setSelectedScale] = useState<string>("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const [activeStack, setActiveStack] = useState<TechStackItem | null>(null);

  const loadStacks = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await fetchAllTechStacks();
      setStacks(items);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : FRAMEWORK_COPY.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAllTechStacks()
      .then((items) => {
        if (!active) return;
        setStacks(items);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : FRAMEWORK_COPY.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const layerCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: stacks.length };
    for (const item of stacks) {
      const key = item.layer.toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [stacks]);

  const availableLanguages = useMemo(() => {
    const langs = new Set<string>();
    for (const item of stacks) {
      if (item.language) langs.add(item.language);
    }
    return Array.from(langs).sort((a, b) => a.localeCompare(b));
  }, [stacks]);

  const filteredStacks = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return stacks.filter((item) => {
      if (
        selectedLayer !== "ALL" &&
        item.layer.toLowerCase() !== selectedLayer.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedLanguage &&
        (item.language ?? "").toLowerCase() !== selectedLanguage.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedScale &&
        !item.scaleTags.some(
          (tag) => tag.toLowerCase() === selectedScale.toLowerCase()
        )
      ) {
        return false;
      }
      if (q) {
        const haystack = `${item.name} ${item.slug} ${item.language ?? ""} ${item.layer}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [stacks, selectedLayer, selectedLanguage, selectedScale, deferredSearch]);

  useWorkbenchStagger(containerRef, "[data-framework-card]", [
    selectedLayer,
    selectedLanguage,
    selectedScale,
    isLoading,
    filteredStacks.length,
  ]);

  const hasFilters = Boolean(
    selectedLayer !== "ALL" ||
      selectedLanguage ||
      selectedScale ||
      search.trim()
  );

  return (
    <div ref={containerRef} className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="workbench-reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <Layers className="h-3.5 w-3.5" />
            <span>{FRAMEWORK_COPY.badge}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
            {FRAMEWORK_COPY.heading}
          </h1>
          <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
            {FRAMEWORK_COPY.subtitle}
          </p>
        </div>
      </header>

      <section
        aria-label="Bộ lọc Framework"
        className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div
          role="tablist"
          aria-label="Lọc theo tầng kiến trúc"
          className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {LAYER_TABS.map((tab) => {
            const active = selectedLayer === tab.id;
            const count = layerCounts[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedLayer(tab.id)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                    active
                      ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                      : "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={FRAMEWORK_COPY.searchPlaceholder}
              aria-label={FRAMEWORK_COPY.searchAriaLabel}
              className="min-h-11 pl-9"
            />
          </div>

          <CustomSelect
            value={selectedLanguage}
            onChange={setSelectedLanguage}
            ariaLabel={FRAMEWORK_COPY.languageAllLabel}
            placeholder={FRAMEWORK_COPY.languageAllLabel}
            options={[
              { value: "", label: FRAMEWORK_COPY.languageAllLabel },
              ...availableLanguages.map((lang) => ({
                value: lang,
                label: lang,
              })),
            ]}
            className="sm:w-48"
            triggerClassName="min-h-11"
          />

          <CustomSelect
            value={selectedScale}
            onChange={setSelectedScale}
            ariaLabel={FRAMEWORK_COPY.scaleAllLabel}
            placeholder={FRAMEWORK_COPY.scaleAllLabel}
            searchable={false}
            options={[
              { value: "", label: FRAMEWORK_COPY.scaleAllLabel },
              ...SCALE_FILTERS.map((scale) => ({
                value: scale,
                label: scale,
              })),
            ]}
            className="sm:w-44"
            triggerClassName="min-h-11"
          />
        </div>
      </section>

      {isLoading ? (
        <div
          aria-label={FRAMEWORK_COPY.loadingAriaLabel}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{FRAMEWORK_COPY.loadErrorTitle}</p>
                <p className="mt-0.5 text-xs opacity-90">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadStacks()}
              className="min-h-11 gap-1.5 self-start"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{FRAMEWORK_COPY.retryLabel}</span>
            </Button>
          </div>
        </div>
      ) : stacks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {FRAMEWORK_COPY.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {FRAMEWORK_COPY.emptyDescriptionPrefix}
            <code className="font-mono">POST /api/v1/admin/sync</code>
            {FRAMEWORK_COPY.emptyDescriptionSuffix}
          </p>
        </div>
      ) : filteredStacks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {FRAMEWORK_COPY.filteredEmptyTitle}
          </p>
          {hasFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedLayer("ALL");
                setSelectedLanguage("");
                setSelectedScale("");
                setSearch("");
              }}
              className="mt-3 min-h-11"
            >
              {FRAMEWORK_COPY.clearFiltersLabel}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStacks.map((stack, idx) => (
            <FrameworkCard
              key={`${stack.id || stack.slug || stack.name}-${idx}`}
              stack={stack}
              onSelect={setActiveStack}
            />
          ))}
        </div>
      )}

      {activeStack ? (
        <FrameworkDetailDrawer
          stack={activeStack}
          onClose={() => setActiveStack(null)}
        />
      ) : null}
    </div>
  );
}
