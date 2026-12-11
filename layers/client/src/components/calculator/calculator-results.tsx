"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  DollarSign,
  FileCode2,
  Lock,
  Network,
  Server,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import {
  FIXED_TOPOLOGY_LAYERS,
  SELECTABLE_LAYER_SLOTS,
  buildMermaidDiagram,
  formatEnvPreview,
} from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import type { EstimateArchitectureResult } from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";
import { cn } from "@/utils/cn";

export interface CalculatorResultsProps {
  estimate: EstimateArchitectureResult | null;
  isEstimating: boolean;
  estimateError: string | null;
  visibleLayers: readonly string[];
  selectedByLayer: Record<string, TechStackItem | undefined>;
}

type ResultTab = "topology" | "cli" | "env";

export function CalculatorResults({
  estimate,
  isEstimating,
  estimateError,
  visibleLayers,
  selectedByLayer,
}: CalculatorResultsProps) {
  const [activeTab, setActiveTab] = useState<ResultTab>("topology");
  const [showMermaid, setShowMermaid] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<"mermaid" | "cli" | "env" | null>(
    null
  );

  const mermaidCode = useMemo(
    () => buildMermaidDiagram(estimate, selectedByLayer),
    [estimate, selectedByLayer]
  );

  const handleCopy = async (
    text: string,
    target: "mermaid" | "cli" | "env"
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(
        () => setCopiedTarget((curr) => (curr === target ? null : curr)),
        1800
      );
    } catch {
      // Clipboard unavailable
    }
  };

  if (estimateError) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Không thể tính toán kiến trúc</p>
            <p className="mt-0.5 text-xs opacity-90">{estimateError}</p>
          </div>
        </div>
      </div>
    );
  }

  if (isEstimating && !estimate) {
    return (
      <div
        aria-label="Đang tính toán kiến trúc"
        className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="h-6 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-24 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
        <div className="h-44 w-full animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
      </div>
    );
  }

  if (!estimate) {
    return null;
  }

  const { compatibility, overEngineeringWarnings, infrastructureEstimate } =
    estimate;
  const hasConflicts = compatibility.conflicts.length > 0;
  const hasIssues =
    hasConflicts ||
    compatibility.warnings.length > 0 ||
    overEngineeringWarnings.length > 0;

  const envBlock = formatEnvPreview(infrastructureEstimate.envPreview);

  const activeSlots = SELECTABLE_LAYER_SLOTS.filter(
    (slot) =>
      visibleLayers.includes(slot.layer) ||
      Boolean(selectedByLayer[slot.layer]) ||
      infrastructureEstimate.containers.some(
        (c) => c.layer.toLowerCase() === slot.layer
      )
  );

  return (
    <section
      aria-label="Kết quả Phân tích Kiến trúc"
      className="workbench-panel-in space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Ước lượng &amp; Kết quả
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {isEstimating ? (
            <span className="text-[11px] text-zinc-500">Đang cập nhật...</span>
          ) : null}
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums",
              compatibility.score >= 85
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : compatibility.score >= 60
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300"
            )}
          >
            Điểm tương thích: {compatibility.score}/100
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            <Server className="h-3.5 w-3.5" />
            <span>Mô hình Kiến trúc</span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {infrastructureEstimate.architecturePattern}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            {infrastructureEstimate.recommendedHosting}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            <DollarSign className="h-3.5 w-3.5" />
            <span>Chi phí Dự kiến</span>
          </div>
          <p className="mt-1 font-mono text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
            ${infrastructureEstimate.estimatedMonthlyCostUsd.min} – $
            {infrastructureEstimate.estimatedMonthlyCostUsd.max}
            <span className="text-xs font-normal text-zinc-500"> / tháng</span>
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Scale: {estimate.scale} · {infrastructureEstimate.containers.length}{" "}
            containers
          </p>
        </div>
      </div>

      {!hasIssues ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Cấu hình hợp lệ, không phát hiện xung đột hay dư thừa cho quy mô{" "}
            <strong>{estimate.scale}</strong>.
          </span>
        </div>
      ) : (
        <div
          role={hasConflicts ? "alert" : "status"}
          className={cn(
            "space-y-2 rounded-xl border px-3.5 py-3 text-xs",
            hasConflicts
              ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              : "border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
          )}
        >
          {compatibility.conflicts.map((issue, idx) => (
            <div key={`c-${issue.code}-${idx}`} className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
              <p>
                <strong>[{issue.code}]</strong> {issue.message}
              </p>
            </div>
          ))}
          {compatibility.warnings.map((warn, idx) => (
            <div key={`w-${warn.code}-${idx}`} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <p>
                <strong>[{warn.code}]</strong> {warn.message}
              </p>
            </div>
          ))}
          {overEngineeringWarnings.map((warn, idx) => (
            <div key={`o-${warn.code}-${idx}`} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div>
                <p>
                  <strong>[{warn.code}]</strong> {warn.message}
                </p>
                <p className="mt-0.5 opacity-90">Gợi ý: {warn.suggestion}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {estimate.recommendedStacks.length > 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            Gợi ý bổ sung cho tầng cốt lõi còn trống:
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {estimate.recommendedStacks.map((rec) => (
              <span
                key={rec.slug}
                className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <strong>{rec.name}</strong> ({rec.layer}
                {rec.defaultPort !== null ? ` :${rec.defaultPort}` : ""})
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <div
          role="tablist"
          aria-label="Chi tiết kết quả kiến trúc"
          className="flex gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-900"
        >
          {(
            [
              { id: "topology", label: "Sơ đồ & Port", icon: Network },
              { id: "cli", label: "Lệnh CLI", icon: Terminal },
              { id: "env", label: "Cấu hình .env", icon: FileCode2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          {activeTab === "topology" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {FIXED_TOPOLOGY_LAYERS.map((fixed) => (
                    <span
                      key={fixed.id}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      {fixed.layerLabel} {fixed.portLabel}
                    </span>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowMermaid((prev) => !prev)}
                  className="min-h-[34px] text-xs"
                >
                  {showMermaid ? "Xem Sơ đồ Port" : "Mermaid (flowchart TD)"}
                </Button>
              </div>

              {showMermaid ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-500">
                      Mã sơ đồ Mermaid (flowchart TD)
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopy(mermaidCode, "mermaid")}
                      className="min-h-[34px] gap-1.5 text-xs"
                    >
                      {copiedTarget === "mermaid" ? (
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
                  <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3 pb-2 font-mono text-[11px] text-zinc-100 dark:border-zinc-800">
                    <code>{mermaidCode}</code>
                  </pre>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeSlots.map((slot) => {
                    const chosen = selectedByLayer[slot.layer];
                    return (
                      <div
                        key={slot.layer}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
                          chosen
                            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                            : "border-zinc-200 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/40"
                        )}
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {slot.shortLabel}
                          </span>
                          <span className="ml-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {chosen ? chosen.name : "Mặc định / Chưa gán"}
                          </span>
                        </div>
                        <span className="shrink-0 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                          {slot.portLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === "cli" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-500">
                  Lệnh khởi tạo nhanh (allaboutit-cli)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopy(estimate.cliCommand, "cli")}
                  className="min-h-[34px] gap-1.5 text-xs"
                >
                  {copiedTarget === "cli" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy CLI</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 dark:border-zinc-800">
                <code>{estimate.cliCommand}</code>
              </pre>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-500">
                  Biến môi trường chuẩn cổng (.env.example)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopy(envBlock, "env")}
                  className="min-h-[34px] gap-1.5 text-xs"
                >
                  {copiedTarget === "env" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy .env</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 pb-2 font-mono text-xs text-zinc-100 dark:border-zinc-800">
                <code>{envBlock}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
