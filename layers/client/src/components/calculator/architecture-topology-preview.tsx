"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Lock, Network } from "lucide-react";
import {
  FIXED_TOPOLOGY_LAYERS,
  SELECTABLE_LAYER_SLOTS,
  buildMermaidDiagram,
} from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import { CALCULATOR_COPY } from "@/constants/copy";
import type { EstimateArchitectureResult } from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";
import { cn } from "@/utils/cn";

export interface ArchitectureTopologyPreviewProps {
  estimate: EstimateArchitectureResult | null;
  selectedByLayer: Record<string, TechStackItem | undefined>;
}

export function ArchitectureTopologyPreview({
  estimate,
  selectedByLayer,
}: ArchitectureTopologyPreviewProps) {
  const [viewMode, setViewMode] = useState<"topology" | "mermaid">("topology");
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const mermaidCode = useMemo(
    () => buildMermaidDiagram(estimate, selectedByLayer),
    [estimate, selectedByLayer]
  );

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(mermaidCode);
      setCopiedMermaid(true);
      setTimeout(() => setCopiedMermaid(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  };

  return (
    <section
      aria-label="Mô phỏng Kiến trúc và Cổng Port"
      className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {CALCULATOR_COPY.topology.heading}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {CALCULATOR_COPY.topology.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={viewMode === "topology" ? "primary" : "outline"}
            size="sm"
            onClick={() => setViewMode("topology")}
          >
            Sơ đồ Tầng &amp; Port
          </Button>
          <Button
            type="button"
            variant={viewMode === "mermaid" ? "primary" : "outline"}
            size="sm"
            onClick={() => setViewMode("mermaid")}
          >
            Mermaid (flowchart TD)
          </Button>
        </div>
      </div>

      {viewMode === "topology" ? (
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {FIXED_TOPOLOGY_LAYERS.map((fixed) => (
              <div
                key={fixed.id}
                className="workbench-card-interactive rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {fixed.layerLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                    <Lock className="h-2.5 w-2.5" />
                    {fixed.portLabel}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                  {fixed.networkZone}
                </p>
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {fixed.description}
                </p>
              </div>
            ))}

            {SELECTABLE_LAYER_SLOTS.map((slot) => {
              const chosen = selectedByLayer[slot.layer];
              return (
                <div
                  key={slot.layer}
                  className={cn(
                    "workbench-card-interactive rounded-xl border p-3",
                    chosen
                      ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {slot.layerLabel}
                    </span>
                    <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                      {slot.portLabel}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                    {slot.networkZone}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-700 dark:text-zinc-300">
                    {chosen ? (
                      <strong>{chosen.name}</strong>
                    ) : (
                      <span className="text-zinc-400">Chưa gán stack</span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Mã sơ đồ Mermaid (flowchart TD)
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyMermaid()}
              className="gap-1.5"
            >
              {copiedMermaid ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Mermaid</span>
                </>
              )}
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs text-zinc-100 dark:border-zinc-800">
            <code>{mermaidCode}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
