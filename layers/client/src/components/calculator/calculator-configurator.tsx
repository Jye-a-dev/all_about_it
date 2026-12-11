"use client";

import { memo, useCallback, useMemo, useState, type DragEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Layers,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  SCALE_OPTIONS,
  SELECTABLE_LAYER_SLOTS,
  TRAFFIC_TIER_OPTIONS,
} from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import {
  CustomSelect,
  type CustomSelectOption,
} from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { CALCULATOR_COPY } from "@/constants/copy";
import type {
  CalculatorScale,
  TrafficTier,
  ValidatedCombination,
} from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";
import { cn } from "@/utils/cn";

export interface CalculatorConfiguratorProps {
  scale: CalculatorScale;
  onScaleChange: (scale: CalculatorScale) => void;
  trafficTier: TrafficTier;
  onTrafficTierChange: (tier: TrafficTier) => void;
  field: string;
  onFieldChange: (field: string) => void;
  domain: string;
  onDomainChange: (domain: string) => void;
  stacks: TechStackItem[];
  combinations: ValidatedCombination[];
  visibleLayers: readonly string[];
  selectedByLayer: Record<string, TechStackItem | undefined>;
  onAssignStack: (layer: string, stack: TechStackItem) => void;
  onClearLayer: (layer: string) => void;
  onAddLayer: (layer: string) => void;
  onRemoveLayer: (layer: string) => void;
  onResetDefaultLayers: () => void;
}

interface StackCardItemProps {
  stack: TechStackItem;
  isSelected: boolean;
  onDragStart: (event: DragEvent<HTMLDivElement>, stack: TechStackItem) => void;
  onAssign: (layer: string, stack: TechStackItem) => void;
}

const StackCardItem = memo(function StackCardItem({
  stack,
  isSelected,
  onDragStart,
  onAssign,
}: StackCardItemProps) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, stack)}
      data-testid={`stack-card-${stack.slug}`}
      className={cn(
        "workbench-card-interactive flex cursor-grab items-center justify-between gap-2 rounded-xl border p-2.5 text-xs active:cursor-grabbing",
        isSelected
          ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30"
          : "border-zinc-200 bg-zinc-50/60 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-600"
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <GripVertical className="h-4 w-4 shrink-0 text-zinc-400" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
            {stack.name}
          </p>
          <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {stack.language ?? "Multi-language"}
            {stack.defaultPort !== null ? ` · :${stack.defaultPort}` : ""}
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant={isSelected ? "secondary" : "outline"}
        size="sm"
        onClick={() => onAssign(stack.layer.toLowerCase(), stack)}
        aria-label={`Chọn ${stack.name} vào tầng ${stack.layer}`}
        className="min-h-9 shrink-0"
      >
        {isSelected
          ? CALCULATOR_COPY.configurator.selectedLabel
          : CALCULATOR_COPY.configurator.chooseLabel}
      </Button>
    </div>
  );
});

export function CalculatorConfigurator({
  scale,
  onScaleChange,
  trafficTier,
  onTrafficTierChange,
  field,
  onFieldChange,
  domain,
  onDomainChange,
  stacks,
  combinations,
  visibleLayers,
  selectedByLayer,
  onAssignStack,
  onClearLayer,
  onAddLayer,
  onRemoveLayer,
  onResetDefaultLayers,
}: CalculatorConfiguratorProps) {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [activeLayer, setActiveLayer] = useState<string>("client");
  const [stackSearch, setStackSearch] = useState("");
  const [dragOverLayer, setDragOverLayer] = useState<string | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);

  const effectiveActiveLayer = visibleLayers.includes(activeLayer)
    ? activeLayer
    : (visibleLayers[0] ?? "client");

  const uniqueFields = useMemo(() => {
    const set = new Set<string>();
    for (const combo of combinations) {
      if (combo.field?.trim()) set.add(combo.field.trim());
    }
    return Array.from(set).sort();
  }, [combinations]);

  const stacksByLayer = useMemo(() => {
    const grouped: Record<string, TechStackItem[]> = {};
    for (const stack of stacks) {
      const key = stack.layer.toLowerCase();
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(stack);
    }
    return grouped;
  }, [stacks]);

  const visibleSlots = useMemo(
    () =>
      visibleLayers
        .map((layerKey) =>
          SELECTABLE_LAYER_SLOTS.find((slot) => slot.layer === layerKey)
        )
        .filter((slot): slot is NonNullable<typeof slot> => Boolean(slot)),
    [visibleLayers]
  );

  const remainingSlots = useMemo(
    () =>
      SELECTABLE_LAYER_SLOTS.filter(
        (slot) => !visibleLayers.includes(slot.layer)
      ),
    [visibleLayers]
  );

  const addLayerOptions = useMemo<CustomSelectOption[]>(
    () =>
      remainingSlots.map((slot) => ({
        value: slot.layer,
        label: slot.layerLabel,
        badge: slot.portLabel,
        description: slot.roleDescription,
        group: slot.slotGroup ?? "Tầng mở rộng",
      })),
    [remainingSlots]
  );

  const activeLayerStacks = useMemo(() => {
    const layerItems = stacksByLayer[effectiveActiveLayer] ?? [];
    const term = stackSearch.trim().toLowerCase();
    if (!term) return layerItems;
    return layerItems.filter(
      (stack) =>
        stack.name.toLowerCase().includes(term) ||
        stack.slug.toLowerCase().includes(term) ||
        (stack.language ?? "").toLowerCase().includes(term)
    );
  }, [stacksByLayer, effectiveActiveLayer, stackSearch]);

  const handleDragStart = useCallback(
    (event: DragEvent<HTMLDivElement>, stack: TechStackItem) => {
      setDropError(null);
      event.dataTransfer.setData("text/plain", stack.slug);
      event.dataTransfer.setData(
        "application/x-allaboutit-stack",
        JSON.stringify({ slug: stack.slug, layer: stack.layer.toLowerCase() })
      );
      event.dataTransfer.effectAllowed = "copy";
    },
    []
  );

  const handleDropOnLayer = (
    event: DragEvent<HTMLDivElement>,
    targetLayer: string
  ) => {
    event.preventDefault();
    setDragOverLayer(null);
    setDropError(null);

    const rawJson = event.dataTransfer.getData(
      "application/x-allaboutit-stack"
    );
    const rawSlug = event.dataTransfer.getData("text/plain");
    let slug = rawSlug.trim();

    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as { slug?: string };
        if (parsed.slug) slug = parsed.slug;
      } catch {
        // Fallback to text/plain slug
      }
    }

    const found = stacks.find((item) => item.slug === slug);
    if (!found) return;

    if (found.layer.toLowerCase() !== targetLayer.toLowerCase()) {
      setDropError(
        `Stack "${found.name}" thuộc tầng "${found.layer}", không thể thả vào khe "${targetLayer}".`
      );
      return;
    }

    onAssignStack(targetLayer, found);
  };

  const activeScaleSpec =
    SCALE_OPTIONS.find((item) => item.value === scale) ?? SCALE_OPTIONS[0];

  const trafficOptions: CustomSelectOption[] = TRAFFIC_TIER_OPTIONS.map(
    (opt) => ({
      value: opt.value,
      label: opt.label,
      description: opt.description,
    })
  );

  return (
    <div className="space-y-5">
      <section
        aria-label="Cấu hình Quy mô & Bối cảnh"
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            1. Quy mô dự án (Scale)
          </h2>
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {activeScaleSpec.isCompact
              ? CALCULATOR_COPY.configurator.compactBadge
              : CALCULATOR_COPY.configurator.fullBadge}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {SCALE_OPTIONS.map((option) => {
            const active = scale === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onScaleChange(option.value)}
                className={cn(
                  "flex min-h-11 flex-col items-start rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 bg-zinc-50/60 text-zinc-900 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-100 dark:hover:border-zinc-600"
                )}
              >
                <span className="text-sm font-semibold">{option.label}</span>
                <span
                  className={cn(
                    "mt-0.5 line-clamp-1 text-[11px]",
                    active
                      ? "text-zinc-200 dark:text-zinc-700"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {option.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <strong>Khuyến nghị:</strong> {activeScaleSpec.recommendation}
        </p>

        <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <button
            type="button"
            aria-expanded={isAdvancedOpen}
            onClick={() => setIsAdvancedOpen((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            {isAdvancedOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Tùy chỉnh nâng cao (Tùy chọn)</span>
          </button>

          {isAdvancedOpen ? (
            <div className="workbench-panel-in mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="calc-field-input"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Lĩnh vực (Field)
                </label>
                <Input
                  id="calc-field-input"
                  list="calc-field-options"
                  value={field}
                  onChange={(e) => onFieldChange(e.target.value)}
                  placeholder="VD: Web, SaaS, AI..."
                />
                <datalist id="calc-field-options">
                  {uniqueFields.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="calc-domain-input"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Miền nghiệp vụ (Domain)
                </label>
                <Input
                  id="calc-domain-input"
                  value={domain}
                  onChange={(e) => onDomainChange(e.target.value)}
                  placeholder="VD: EdTech, FinTech..."
                />
              </div>

              <div>
                <label
                  htmlFor="calc-traffic-select"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Mức tải dự kiến (Traffic Tier)
                </label>
                <CustomSelect
                  id="calc-traffic-select"
                  value={trafficTier}
                  onChange={(val) => onTrafficTierChange(val as TrafficTier)}
                  ariaLabel="Mức tải dự kiến (Traffic Tier)"
                  searchable={false}
                  options={trafficOptions}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section
        aria-label="Chọn Stack theo Tầng"
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                2. Chọn công nghệ theo Tầng kiến trúc
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Bấm vào tầng để lọc công nghệ, chọn qua danh sách hoặc kéo thả trực tiếp vào khe tầng.
              </p>
            </div>
          </div>

          {visibleLayers.length >= 3 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetDefaultLayers}
              className="min-h-9 gap-1.5 text-xs text-zinc-600 dark:text-zinc-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại 2 tầng mặc định</span>
            </Button>
          ) : null}
        </div>

        {dropError ? (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {dropError}
          </div>
        ) : null}

        <div className="space-y-3">
          {visibleSlots.map((slot) => {
            const selected = selectedByLayer[slot.layer];
            const layerStacks = stacksByLayer[slot.layer] ?? [];
            const isDragTarget = dragOverLayer === slot.layer;
            const isActive = effectiveActiveLayer === slot.layer;

            const stackSelectOptions: CustomSelectOption[] = [
              { value: "", label: "-- Chọn công nghệ --" },
              ...layerStacks.map((item) => ({
                value: item.slug,
                label: item.name,
                badge: item.language ?? undefined,
                description: item.archType ?? undefined,
              })),
            ];

            return (
              <div
                key={slot.layer}
                data-testid={`layer-slot-${slot.layer}`}
                onClick={() => {
                  if (effectiveActiveLayer !== slot.layer) {
                    setActiveLayer(slot.layer);
                    setStackSearch("");
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  setDragOverLayer(slot.layer);
                }}
                onDragLeave={() => {
                  if (dragOverLayer === slot.layer) setDragOverLayer(null);
                }}
                onDrop={(e) => handleDropOnLayer(e, slot.layer)}
                className={cn(
                  "rounded-xl border p-3.5 transition-colors",
                  isDragTarget
                    ? "border-dashed border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                    : isActive
                      ? "border-zinc-900 bg-zinc-50/80 dark:border-zinc-500 dark:bg-zinc-900/70"
                      : selected
                        ? "border-zinc-300 bg-zinc-50/40 dark:border-zinc-700 dark:bg-zinc-900/40"
                        : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {slot.layerLabel}
                    </span>
                    <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                      {slot.portLabel}
                    </span>
                    <span className="rounded border border-zinc-200 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                      {slot.networkZone}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CustomSelect
                      value={selected?.slug ?? ""}
                      onChange={(slug) => {
                        if (!slug) {
                          onClearLayer(slot.layer);
                          return;
                        }
                        const match = layerStacks.find((s) => s.slug === slug);
                        if (match) onAssignStack(slot.layer, match);
                      }}
                      ariaLabel={`Chọn stack cho ${slot.layerLabel}`}
                      placeholder="-- Chọn công nghệ --"
                      searchPlaceholder={`Tìm stack ${slot.shortLabel}...`}
                      options={stackSelectOptions}
                      className="w-52 sm:w-56"
                      triggerClassName="h-9"
                    />

                    {selected ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onClearLayer(slot.layer)}
                        aria-label={`Bỏ chọn ${slot.layerLabel}`}
                        className="min-h-9 min-w-9 p-0"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-zinc-500" />
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={visibleLayers.length <= 1}
                      onClick={() => onRemoveLayer(slot.layer)}
                      aria-label={`Gỡ tầng ${slot.layerLabel}`}
                      className="min-h-9 min-w-9 p-0 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {selected
                    ? `Đang chọn: ${selected.name} (${selected.slug})`
                    : slot.roleDescription}
                </p>

                {isActive ? (
                  <div
                    className="mt-3 space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
                      <Input
                        value={stackSearch}
                        onChange={(e) => setStackSearch(e.target.value)}
                        placeholder={`Tìm công nghệ tầng ${slot.shortLabel}...`}
                        aria-label="Tìm kiếm TechStack"
                        className="h-9 pl-9 text-xs"
                      />
                    </div>

                    <div
                      aria-label="Danh sách TechStack khả dụng"
                      className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
                    >
                      {activeLayerStacks.length === 0 ? (
                        <p className="col-span-full rounded-lg border border-dashed border-zinc-300 p-3 text-center text-xs text-zinc-500 dark:border-zinc-800">
                          Không có công nghệ khả dụng cho tầng này.
                        </p>
                      ) : (
                        activeLayerStacks.map((stack) => (
                          <StackCardItem
                            key={stack.slug}
                            stack={stack}
                            isSelected={selected?.slug === stack.slug}
                            onDragStart={handleDragStart}
                            onAssign={onAssignStack}
                          />
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {remainingSlots.length > 0 ? (
          <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <CustomSelect
              value=""
              onChange={(layer) => {
                if (!layer) return;
                onAddLayer(layer);
                setActiveLayer(layer);
                setStackSearch("");
              }}
              ariaLabel="Thêm tầng kiến trúc"
              placeholder={`+ Thêm tầng kiến trúc (${remainingSlots.length} tầng còn lại)`}
              searchPlaceholder="Tìm tầng (Database, Cache, AI, Mobile...)"
              options={addLayerOptions}
              triggerClassName="border-dashed bg-zinc-50/50 dark:bg-zinc-900/40"
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
