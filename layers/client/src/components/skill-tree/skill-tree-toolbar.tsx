"use client";

import {
  BookOpen,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Layers,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SKILL_TREE_COPY } from "@/constants/copy";
import { cn } from "@/utils/cn";
import {
  getColorBadgeClasses,
  type ColorBucket,
  type PillarFilter,
} from "./skill-tree-utils";

export interface SkillTreeToolbarProps {
  pillar: PillarFilter;
  onPillarChange: (pillar: PillarFilter) => void;
  byColor: string | null;
  onColorChange: (color: string | null) => void;
  colorBuckets: readonly ColorBucket[];
  search: string;
  onSearchChange: (value: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

const PILLAR_OPTIONS: ReadonlyArray<{
  value: PillarFilter;
  label: string;
  icon: typeof Layers;
}> = [
  { value: "ALL", label: "Tất cả", icon: Layers },
  { value: "Knowledge", label: "Knowledge", icon: BookOpen },
  {
    value: "Programming_Language",
    label: "Programming Language",
    icon: Code2,
  },
];

export function SkillTreeToolbar({
  pillar,
  onPillarChange,
  byColor,
  onColorChange,
  colorBuckets,
  search,
  onSearchChange,
  onExpandAll,
  onCollapseAll,
}: SkillTreeToolbarProps) {
  return (
    <section
      aria-label="Bộ lọc cây tri thức"
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Chọn trụ cột kiến thức"
          className="inline-flex flex-wrap gap-1.5 rounded-xl border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900"
        >
          {PILLAR_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = pillar === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onPillarChange(opt.value)}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-55 flex-1 sm:w-72 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={SKILL_TREE_COPY.searchPlaceholder}
              aria-label={SKILL_TREE_COPY.searchAriaLabel}
              className="pl-9 text-xs"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExpandAll}
            className="min-h-9 gap-1 text-xs"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span>{SKILL_TREE_COPY.expandAllLabel}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCollapseAll}
            className="min-h-9 gap-1 text-xs"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span>{SKILL_TREE_COPY.collapseAllLabel}</span>
          </Button>
        </div>
      </div>

      {colorBuckets.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {SKILL_TREE_COPY.colorFilterLabel}
          </span>
          {colorBuckets.map((bucket) => {
            const active =
              byColor?.toLowerCase() === bucket.color.toLowerCase();
            return (
              <button
                key={bucket.color}
                type="button"
                aria-label={`Lọc màu ${bucket.color}`}
                aria-pressed={active}
                onClick={() => onColorChange(active ? null : bucket.color)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all",
                  getColorBadgeClasses(bucket.color),
                  active
                    ? "ring-2 ring-zinc-900 ring-offset-1 dark:ring-zinc-100 dark:ring-offset-zinc-950"
                    : "opacity-85 hover:opacity-100"
                )}
              >
                <span>{bucket.color}</span>
                <span className="rounded-full bg-black/10 px-1.5 py-0.2 font-mono text-[10px] dark:bg-white/15">
                  {bucket.count}
                </span>
              </button>
            );
          })}

          {byColor ? (
            <button
              type="button"
              onClick={() => onColorChange(null)}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <X className="h-3 w-3" />
              <span>{SKILL_TREE_COPY.clearColorLabel}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
