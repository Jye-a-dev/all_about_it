"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Calculator, RefreshCw, Sparkles } from "lucide-react";
import { DEFAULT_VISIBLE_LAYERS } from "@/components/calculator/calculator-constants";
import { CalculatorConfigurator } from "@/components/calculator/calculator-configurator";
import { CalculatorResults } from "@/components/calculator/calculator-results";
import { Button } from "@/components/ui/button";
import { CALCULATOR_COPY } from "@/constants/copy";
import { useDebounce } from "@/hooks/useDebounce";
import {
  estimateArchitecture,
  fetchCalculatorCombinations,
  fetchCalculatorRegistry,
  fetchCalculatorStacks,
} from "@/lib/calculator-api";
import type {
  CalculatorRegistryResponse,
  CalculatorScale,
  EstimateArchitectureResult,
  TrafficTier,
  ValidatedCombination,
} from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";

const SavePresetModal = dynamic(() =>
  import("@/components/calculator/save-preset-modal").then(
    (mod) => mod.SavePresetModal
  )
);

const CombinationsDrawer = dynamic(() =>
  import("@/components/calculator/combinations-drawer").then(
    (mod) => mod.CombinationsDrawer
  )
);

function CalculatorLoadingSkeleton() {
  return (
    <div
      aria-label={CALCULATOR_COPY.loadingAriaLabel}
      className="grid gap-6 lg:grid-cols-12"
    >
      <div className="space-y-4 lg:col-span-7">
        <div className="h-44 w-full animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
        <div className="h-72 w-full animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
      </div>
      <div className="lg:col-span-5">
        <div className="h-96 w-full animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
      </div>
    </div>
  );
}

function CalculatorWorkspace() {
  const searchParams = useSearchParams();
  const initialStackSlug =
    searchParams.get("stack")?.trim().toLowerCase() ?? "";

  const [registry, setRegistry] = useState<CalculatorRegistryResponse | null>(
    null
  );
  const [stacks, setStacks] = useState<TechStackItem[]>([]);
  const [combinations, setCombinations] = useState<ValidatedCombination[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [scale, setScale] = useState<CalculatorScale>("Solo");
  const [trafficTier, setTrafficTier] = useState<TrafficTier>("low");
  const [field, setField] = useState("");
  const [domain, setDomain] = useState("");
  const [visibleLayers, setVisibleLayers] = useState<string[]>([
    ...DEFAULT_VISIBLE_LAYERS,
  ]);
  const [selectedByLayer, setSelectedByLayer] = useState<
    Record<string, TechStackItem | undefined>
  >({});

  const [isCombinationsOpen, setIsCombinationsOpen] = useState(false);

  const [estimate, setEstimate] = useState<EstimateArchitectureResult | null>(
    null
  );
  const [settledEstimateKey, setSettledEstimateKey] = useState<string>("");
  const [estimateError, setEstimateError] = useState<string | null>(null);

  const prefilledSlugRef = useRef<string>("");

  const applyInitialPayload = useCallback(
    (
      regData: CalculatorRegistryResponse,
      stacksData: { items: TechStackItem[] },
      combosData: ValidatedCombination[]
    ) => {
      setRegistry(regData);
      setStacks(stacksData.items);
      setCombinations(
        combosData.length > 0 ? combosData : regData.combinations
      );
      if (
        initialStackSlug &&
        prefilledSlugRef.current !== initialStackSlug
      ) {
        const matched = stacksData.items.find(
          (item) => item.slug.toLowerCase() === initialStackSlug
        );
        if (matched) {
          prefilledSlugRef.current = initialStackSlug;
          const layerKey = matched.layer.toLowerCase();
          setVisibleLayers((prev) =>
            prev.includes(layerKey) ? prev : [...prev, layerKey]
          );
          setSelectedByLayer((prev) => ({
            ...prev,
            [layerKey]: matched,
          }));
        }
      }
      setLoadError(null);
    },
    [initialStackSlug]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [regData, stacksData, combosData] = await Promise.all([
        fetchCalculatorRegistry(),
        fetchCalculatorStacks({ limit: 100 }),
        fetchCalculatorCombinations(),
      ]);
      applyInitialPayload(regData, stacksData, combosData);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : CALCULATOR_COPY.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyInitialPayload]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCalculatorRegistry(),
      fetchCalculatorStacks({ limit: 100 }),
      fetchCalculatorCombinations(),
    ])
      .then(([regData, stacksData, combosData]) => {
        if (!active) return;
        applyInitialPayload(regData, stacksData, combosData);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : CALCULATOR_COPY.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyInitialPayload]);

  const selectedSlugs = useMemo(
    () =>
      Object.values(selectedByLayer)
        .filter((item): item is TechStackItem => item !== undefined)
        .map((item) => item.slug)
        .sort(),
    [selectedByLayer]
  );

  const estimateInput = useMemo(
    () => ({
      scale,
      field: field.trim() || undefined,
      domain: domain.trim() || undefined,
      trafficTier,
      stackSlugs: selectedSlugs,
    }),
    [scale, field, domain, trafficTier, selectedSlugs]
  );

  const debouncedEstimateInput = useDebounce(estimateInput, 150);
  const debouncedEstimateKey = useMemo(
    () => JSON.stringify(debouncedEstimateInput),
    [debouncedEstimateInput]
  );

  const canEstimate =
    !isLoading &&
    !loadError &&
    (stacks.length > 0 || combinations.length > 0);
  const isEstimating =
    canEstimate && settledEstimateKey !== debouncedEstimateKey;

  useEffect(() => {
    if (!canEstimate) return;

    let active = true;
    estimateArchitecture(debouncedEstimateInput)
      .then((result) => {
        if (!active) return;
        setEstimate(result);
        setEstimateError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setEstimateError(
          error instanceof Error
            ? error.message
            : CALCULATOR_COPY.results.errorFallback
        );
      })
      .finally(() => {
        if (active) setSettledEstimateKey(debouncedEstimateKey);
      });

    return () => {
      active = false;
    };
  }, [canEstimate, debouncedEstimateInput, debouncedEstimateKey]);

  const handleAssignStack = useCallback(
    (layer: string, stack: TechStackItem) => {
      setSelectedByLayer((prev) => ({
        ...prev,
        [layer.toLowerCase()]: stack,
      }));
    },
    []
  );

  const handleClearLayer = useCallback((layer: string) => {
    setSelectedByLayer((prev) => {
      const next = { ...prev };
      delete next[layer.toLowerCase()];
      return next;
    });
  }, []);

  const handleAddLayer = useCallback((layer: string) => {
    const key = layer.toLowerCase();
    setVisibleLayers((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }, []);

  const handleRemoveLayer = useCallback((layer: string) => {
    const key = layer.toLowerCase();
    setVisibleLayers((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item !== key);
    });
    setSelectedByLayer((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleResetDefaultLayers = useCallback(() => {
    setVisibleLayers([...DEFAULT_VISIBLE_LAYERS]);
    setSelectedByLayer((prev) => {
      const next: Record<string, TechStackItem | undefined> = {};
      for (const key of DEFAULT_VISIBLE_LAYERS) {
        if (prev[key]) next[key] = prev[key];
      }
      return next;
    });
  }, []);

  const handleApplyCombination = useCallback(
    (combo: ValidatedCombination) => {
      if (combo.field) setField(combo.field);

      const haystack =
        `${combo.name} ${combo.formula ?? ""} ${combo.explain ?? ""}`.toLowerCase();
      const matchedByLayer: Record<string, TechStackItem> = {};

      for (const stack of stacks) {
        const layerKey = stack.layer.toLowerCase();
        if (matchedByLayer[layerKey]) continue;
        if (
          haystack.includes(stack.name.toLowerCase()) ||
          haystack.includes(stack.slug.toLowerCase())
        ) {
          matchedByLayer[layerKey] = stack;
        }
      }

      const matchedLayers = Object.keys(matchedByLayer);
      if (matchedLayers.length > 0) {
        setVisibleLayers((prev) => {
          const next = [...prev];
          for (const l of matchedLayers) {
            if (!next.includes(l)) next.push(l);
          }
          return next;
        });
        setSelectedByLayer((prev) => ({ ...prev, ...matchedByLayer }));
      }
    },
    [stacks]
  );

  const isEmptyDatabase =
    !isLoading &&
    !loadError &&
    stacks.length === 0 &&
    combinations.length === 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="workbench-reveal flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
            <h1 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl dark:text-zinc-50">
              Gợi ý &amp; Tính toán Kiến trúc Dự án
            </h1>
            {registry?.versionHash ? (
              <span className="hidden rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline-block dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                {registry.versionHash.slice(0, 8)}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-zinc-600 sm:text-sm dark:text-zinc-400">
            Chọn quy mô phù hợp, gán công nghệ theo từng tầng và nhận sơ đồ chuẩn cổng cùng lệnh khởi tạo ngay.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-start gap-2">
          {combinations.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setIsCombinationsOpen(true)}
              className="min-h-[40px] gap-1.5"
            >
              <Sparkles className="h-4 w-4" />
              <span>Tổ hợp mẫu</span>
            </Button>
          ) : null}

          <SavePresetModal
            scale={scale}
            field={field}
            domain={domain}
            selectedByLayer={selectedByLayer}
            estimate={estimate}
          />
        </div>
      </header>

      {isLoading ? (
        <CalculatorLoadingSkeleton />
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {CALCULATOR_COPY.loadErrorTitle}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              className="min-h-[44px] gap-1.5 self-start"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{CALCULATOR_COPY.retryLabel}</span>
            </Button>
          </div>
        </div>
      ) : isEmptyDatabase ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {CALCULATOR_COPY.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {CALCULATOR_COPY.emptyDescriptionPrefix}
            <code className="font-mono">POST /api/v1/admin/sync</code>
            {CALCULATOR_COPY.emptyDescriptionSuffix}
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CalculatorConfigurator
              scale={scale}
              onScaleChange={setScale}
              trafficTier={trafficTier}
              onTrafficTierChange={setTrafficTier}
              field={field}
              onFieldChange={setField}
              domain={domain}
              onDomainChange={setDomain}
              stacks={stacks}
              combinations={combinations}
              visibleLayers={visibleLayers}
              selectedByLayer={selectedByLayer}
              onAssignStack={handleAssignStack}
              onClearLayer={handleClearLayer}
              onAddLayer={handleAddLayer}
              onRemoveLayer={handleRemoveLayer}
              onResetDefaultLayers={handleResetDefaultLayers}
            />
          </div>

          <div className="lg:sticky lg:top-20 lg:col-span-5">
            <CalculatorResults
              estimate={estimate}
              isEstimating={isEstimating}
              estimateError={estimateError}
              visibleLayers={visibleLayers}
              selectedByLayer={selectedByLayer}
            />
          </div>
        </div>
      )}

      <CombinationsDrawer
        isOpen={isCombinationsOpen}
        combinations={combinations}
        onClose={() => setIsCombinationsOpen(false)}
        onApply={handleApplyCombination}
      />
    </div>
  );
}

export default function CalculatorPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <CalculatorLoadingSkeleton />
        </div>
      }
    >
      <CalculatorWorkspace />
    </Suspense>
  );
}
