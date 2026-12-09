"use client";

import { useMemo, useState, type DragEvent } from "react";
import { GripVertical, Layers, Search, Sparkles, Trash2 } from "lucide-react";
import {
  SCALE_OPTIONS,
  SELECTABLE_LAYER_SLOTS,
  TRAFFIC_TIER_OPTIONS,
} from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  selectedByLayer: Record<string, TechStackItem | undefined>;
  onAssignStack: (layer: string, stack: TechStackItem) => void;
  onClearLayer: (layer: string) => void;
  onApplyCombination: (combo: ValidatedCombination) => void;
}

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
  selectedByLayer,
  onAssignStack,
  onClearLayer,
  onApplyCombination,
}: CalculatorConfiguratorProps) {
  const [layerFilter, setLayerFilter] = useState<string>("all");
  const [stackSearch, setStackSearch] = useState("");
  const [dragOverLayer, setDragOverLayer] = useState<string | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);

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

  const availableLayerTabs = useMemo(() => {
    const set = new Set<string>(SELECTABLE_LAYER_SLOTS.map((s) => s.layer));
    for (const s of stacks) set.add(s.layer.toLowerCase());
    return ["all", ...Array.from(set)];
  }, [stacks]);

  const filteredStacks = useMemo(() => {
    const term = stackSearch.trim().toLowerCase();
    return stacks.filter((stack) => {
      if (
        layerFilter !== "all" &&
        stack.layer.toLowerCase() !== layerFilter.toLowerCase()
      ) {
        return false;
      }
      if (!term) return true;
      return (
        stack.name.toLowerCase().includes(term) ||
        stack.slug.toLowerCase().includes(term) ||
        (stack.language ?? "").toLowerCase().includes(term)
      );
    });
  }, [stacks, layerFilter, stackSearch]);

  const visibleCombinations = useMemo(() => {
    const fieldTerm = field.trim().toLowerCase();
    return combinations
      .filter((combo) => {
        if (fieldTerm && !combo.field.toLowerCase().includes(fieldTerm)) {
          return false;
        }
        return true;
      })
      .slice(0, 6);
  }, [combinations, field]);

  const handleDragStart = (
    event: DragEvent<HTMLDivElement>,
    stack: TechStackItem
  ) => {
    setDropError(null);
    event.dataTransfer.setData("text/plain", stack.slug);
    event.dataTransfer.setData(
      "application/x-allaboutit-stack",
      JSON.stringify({ slug: stack.slug, layer: stack.layer.toLowerCase() })
    );
    event.dataTransfer.effectAllowed = "copy";
  };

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

  return (
    <div className="space-y-6">
      <section
        aria-label="Cấu hình Quy mô & Bối cảnh"
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              1. Bối cảnh &amp; Quy mô dự án (Scale)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Chọn quy mô thực tế để hệ thống tự kiểm soát ngưỡng chống
              over-engineering.
            </p>
          </div>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {activeScaleSpec.isCompact
              ? "Chế độ Tinh gọn (<= 3 tầng)"
              : "Chế độ Đầy đủ (7-Layer + AI)"}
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
                  "flex flex-col items-start rounded-xl border p-3 text-left transition-colors",
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 bg-zinc-50/60 text-zinc-900 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-100 dark:hover:border-zinc-600"
                )}
              >
                <span className="text-sm font-semibold">{option.label}</span>
                <span
                  className={cn(
                    "mt-1 text-xs",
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
          <strong>Khuyến nghị ({activeScaleSpec.label}):</strong>{" "}
          {activeScaleSpec.recommendation}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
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
              placeholder="VD: EdTech, FinTech, E-Commerce..."
            />
          </div>

          <div>
            <label
              htmlFor="calc-traffic-select"
              className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Mức tải dự kiến (Traffic Tier)
            </label>
            <select
              id="calc-traffic-select"
              value={trafficTier}
              onChange={(e) =>
                onTrafficTierChange(e.target.value as TrafficTier)
              }
              className="flex h-10 w-full rounded-lg border border-zinc-300 bg-transparent px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {TRAFFIC_TIER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.description}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {visibleCombinations.length > 0 ? (
        <section
          aria-label="Tổ hợp mẫu từ Registry"
          className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Áp dụng nhanh Tổ hợp mẫu (Combinations)
            </h2>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCombinations.map((combo, idx) => (
              <div
                key={`${combo.name}-${idx}`}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {combo.name}
                    </span>
                    <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {combo.field}
                    </span>
                  </div>
                  {combo.formula ? (
                    <p className="mt-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                      {combo.formula}
                    </p>
                  ) : null}
                  {combo.explain ? (
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {combo.explain}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onApplyCombination(combo)}
                  className="mt-2.5 w-full"
                >
                  Áp dụng tổ hợp
                </Button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section
        aria-label="Kéo thả và Chọn Stack theo Tầng"
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                2. Kéo thả hoặc Chọn TechStack theo Tầng
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Kéo thẻ TechStack vào khe tầng tương ứng hoặc dùng menu chọn
                trực tiếp.
              </p>
            </div>
          </div>
        </div>

        {dropError ? (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {dropError}
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
              <Input
                value={stackSearch}
                onChange={(e) => setStackSearch(e.target.value)}
                placeholder="Tìm stack (Next.js, NestJS, FastAPI...)"
                aria-label="Tìm kiếm TechStack"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableLayerTabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLayerFilter(tab)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors",
                    layerFilter === tab
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div
              aria-label="Danh sách TechStack khả dụng"
              className="max-h-96 space-y-2 overflow-y-auto pr-1"
            >
              {filteredStacks.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
                  Không tìm thấy TechStack phù hợp.
                </p>
              ) : (
                filteredStacks.map((stack) => {
                  const isSelected =
                    selectedByLayer[stack.layer.toLowerCase()]?.slug ===
                    stack.slug;
                  return (
                    <div
                      key={stack.slug}
                      draggable
                      onDragStart={(e) => handleDragStart(e, stack)}
                      data-testid={`stack-card-${stack.slug}`}
                      className={cn(
                        "flex cursor-grab items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors active:cursor-grabbing",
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
                            {stack.layer}
                            {stack.defaultPort !== null
                              ? ` · :${stack.defaultPort}`
                              : " · N/A"}
                            {stack.language ? ` · ${stack.language}` : ""}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant={isSelected ? "secondary" : "outline"}
                        size="sm"
                        onClick={() =>
                          onAssignStack(stack.layer.toLowerCase(), stack)
                        }
                        aria-label={`Chọn ${stack.name} vào tầng ${stack.layer}`}
                      >
                        {isSelected ? "Đang chọn" : "Chọn"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-2.5 lg:col-span-7">
            {SELECTABLE_LAYER_SLOTS.map((slot) => {
              const selected = selectedByLayer[slot.layer];
              const layerStacks = stacksByLayer[slot.layer] ?? [];
              const isDragTarget = dragOverLayer === slot.layer;

              return (
                <div
                  key={slot.layer}
                  data-testid={`layer-slot-${slot.layer}`}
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
                    "rounded-xl border p-3 transition-colors",
                    isDragTarget
                      ? "border-dashed border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                      : selected
                        ? "border-zinc-900 bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-900/70"
                        : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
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
                      <span className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                        {slot.networkZone}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Chọn stack cho ${slot.layerLabel}`}
                        value={selected?.slug ?? ""}
                        onChange={(e) => {
                          const slug = e.target.value;
                          if (!slug) {
                            onClearLayer(slot.layer);
                            return;
                          }
                          const match = layerStacks.find(
                            (s) => s.slug === slug
                          );
                          if (match) onAssignStack(slot.layer, match);
                        }}
                        className="h-8 rounded-md border border-zinc-300 bg-transparent px-2 text-xs text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        <option value="">-- Kéo thả hoặc chọn --</option>
                        {layerStacks.map((item) => (
                          <option key={item.slug} value={item.slug}>
                            {item.name}
                            {item.language ? ` (${item.language})` : ""}
                          </option>
                        ))}
                      </select>

                      {selected ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onClearLayer(slot.layer)}
                          aria-label={`Bỏ chọn ${slot.layerLabel}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-zinc-500" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {selected
                      ? `Đang chọn: ${selected.name} (${selected.slug})`
                      : slot.roleDescription}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
