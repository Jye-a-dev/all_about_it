"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  Server,
  ShieldAlert,
} from "lucide-react";
import { CALCULATOR_COPY } from "@/constants/copy";
import type { EstimateArchitectureResult } from "@/types/calculator";
import { cn } from "@/utils/cn";

export interface CalculatorResultsProps {
  estimate: EstimateArchitectureResult | null;
  isEstimating: boolean;
  estimateError: string | null;
}

export function CalculatorResults({
  estimate,
  isEstimating,
  estimateError,
}: CalculatorResultsProps) {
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
      </div>
    );
  }

  if (!estimate) {
    return null;
  }

  const { compatibility, overEngineeringWarnings, infrastructureEstimate } =
    estimate;
  const hasIssues =
    compatibility.conflicts.length > 0 ||
    compatibility.warnings.length > 0 ||
    overEngineeringWarnings.length > 0;

  return (
    <section
      aria-label="Kết quả Phân tích Kiến trúc"
      className="workbench-panel-in space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {CALCULATOR_COPY.results.heading}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {isEstimating ? (
            <span className="text-xs text-zinc-500">Đang cập nhật...</span>
          ) : null}
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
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

      {!hasIssues ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Cấu hình kiến trúc hợp lệ, không phát hiện xung đột cổng Port hay
            over-engineering cho quy mô <strong>{estimate.scale}</strong>.
          </span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {compatibility.conflicts.map((issue, idx) => (
            <div
              key={`${issue.code}-${idx}`}
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">
                  Xung đột [{issue.code}]
                  {issue.layer ? ` · Tầng ${issue.layer}` : ""}
                </p>
                <p className="mt-0.5">{issue.message}</p>
              </div>
            </div>
          ))}

          {compatibility.warnings.map((warn, idx) => (
            <div
              key={`${warn.code}-${idx}`}
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Cảnh báo [{warn.code}]</p>
                <p className="mt-0.5">{warn.message}</p>
              </div>
            </div>
          ))}

          {overEngineeringWarnings.map((warn, idx) => (
            <div
              key={`${warn.code}-${idx}`}
              className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Cảnh báo Quy mô (Anti-Over-Engineering) [{warn.code}]
                </p>
                <p className="mt-0.5">{warn.message}</p>
                <p className="mt-1 font-medium text-amber-800 dark:text-amber-300">
                  Gợi ý: {warn.suggestion}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <Server className="h-3.5 w-3.5" />
            <span>Mô hình Kiến trúc Đề xuất</span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {infrastructureEstimate.architecturePattern}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Hosting: {infrastructureEstimate.recommendedHosting}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <DollarSign className="h-3.5 w-3.5" />
            <span>Chi phí Hạ tầng Dự kiến</span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            ${infrastructureEstimate.estimatedMonthlyCostUsd.min} – $
            {infrastructureEstimate.estimatedMonthlyCostUsd.max}
            <span className="text-xs font-normal text-zinc-500"> / tháng</span>
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Mức tải: {estimate.trafficTier} ·{" "}
            {infrastructureEstimate.containers.length} container(s)
          </p>
        </div>
      </div>

      {infrastructureEstimate.containers.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Danh sách Container &amp; Cổng Port dự kiến
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {infrastructureEstimate.containers.map((container) => (
              <div
                key={`${container.name}-${container.layer}`}
                className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                    {container.name}
                  </p>
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {container.role}
                  </p>
                </div>
                <span className="ml-2 shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  {container.port !== null ? `:${container.port}` : "N/A"}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {estimate.recommendedStacks.length > 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Stack gợi ý cho các tầng cốt lõi còn thiếu:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {estimate.recommendedStacks.map((rec) => (
              <span
                key={rec.slug}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <strong>{rec.name}</strong> ({rec.layer}
                {rec.defaultPort !== null ? ` :${rec.defaultPort}` : ""})
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
