"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  Activity,
  AlertCircle,
  Database,
  Layers,
  Lock,
  Network,
  RefreshCw,
  Server,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ARCHITECTURE_MAP_COPY } from "@/constants/copy";
import { useWorkbenchSpotlight } from "@/hooks/use-workbench-spotlight";
import { fetchActiveRegistry, fetchSystemHealth } from "@/lib/portal-api";
import type { ActiveRegistryResponse, HealthStatus } from "@/types/portal";
import { cn } from "@/utils/cn";

export interface ArchitectureLayerSpec {
  id: string;
  order: number;
  name: string;
  shortTitle: string;
  lockedPort: string;
  coreTech: string;
  networkZone: "edge_net" | "edge_net + data_net" | "data_net (internal)" | "local_terminal";
  dataFlowRule: string;
  healthSource: "gateway" | "client" | "server" | "ai" | "database" | "redis" | "registry";
}

export const ARCHITECTURE_LAYERS: readonly ArchitectureLayerSpec[] = [
  {
    id: "layer-1-edge",
    order: 1,
    name: "Layer 1 — Edge Proxy",
    shortTitle: "Edge Proxy",
    lockedPort: ":80 / :443",
    coreTech: "Caddy 2 (HTTPS, zstd/gzip, flush_interval -1)",
    networkZone: "edge_net",
    dataFlowRule:
      "Cổng vào công khai duy nhất. Định tuyến / -> :5000, /api/* -> :3000, /ai/* -> :3100; triệt tiêu CORS.",
    healthSource: "gateway",
  },
  {
    id: "layer-2-portal",
    order: 2,
    name: "Layer 2 — Web Portal",
    shortTitle: "Web Portal",
    lockedPort: ":5000",
    coreTech: "Next.js App Router + TypeScript + Tailwind CSS",
    networkZone: "edge_net",
    dataFlowRule:
      "Chỉ gọi đường dẫn tương đối /api/v1/* (hoặc proxy rewrites khi dev). Kiểm soát giao diện bằng RBAC 4 vai trò.",
    healthSource: "client",
  },
  {
    id: "layer-3-api",
    order: 3,
    name: "Layer 3 — Core API",
    shortTitle: "Core API",
    lockedPort: ":3000",
    coreTech: "NestJS + Fastify + Prisma + Swagger (/docs)",
    networkZone: "edge_net + data_net",
    dataFlowRule:
      "Xác thực JWT, kiểm tra RBAC & owner_id === user.id, phục vụ Registry cache-aside <150ms và điều phối AI quota.",
    healthSource: "server",
  },
  {
    id: "layer-4-ai",
    order: 4,
    name: "Layer 4 — AI Copilot",
    shortTitle: "AI Copilot",
    lockedPort: ":3100",
    coreTech: "Python FastAPI + pgvector RAG",
    networkZone: "edge_net + data_net",
    dataFlowRule:
      "Xử lý truy vấn RAG từ knowledge_chunks. Mọi yêu cầu người dùng đi qua Server :3000 để kiểm soát hạn mức Redis.",
    healthSource: "ai",
  },
  {
    id: "layer-5-db",
    order: 5,
    name: "Layer 5 — PostgreSQL + pgvector",
    shortTitle: "PostgreSQL",
    lockedPort: ":5432",
    coreTech: "PostgreSQL 16 + pgvector",
    networkZone: "data_net (internal)",
    dataFlowRule:
      "Cô lập hoàn toàn trong data_net (internal: true). Không expose cổng ra host; chỉ nhận kết nối từ Server và AI.",
    healthSource: "database",
  },
  {
    id: "layer-6-redis",
    order: 6,
    name: "Layer 6 — Redis Cache & Queue",
    shortTitle: "Redis Cache",
    lockedPort: ":6379",
    coreTech: "Redis 7 + BullMQ",
    networkZone: "data_net (internal)",
    dataFlowRule:
      "Lưu cache Registry (<150ms), danh sách thu hồi JWT, bộ đếm quota AI/Export và hàng đợi đồng bộ CMS.",
    healthSource: "redis",
  },
  {
    id: "layer-7-cli",
    order: 7,
    name: "Layer 7 — CLI & 1-Way Sync",
    shortTitle: "CLI & Sync",
    lockedPort: "CLI / Readonly",
    coreTech: "allaboutit-cli + Google Sheets/Drive Readonly Sync",
    networkZone: "local_terminal",
    dataFlowRule:
      "Đồng bộ 1 chiều readonly từ Google Sheets/Drive vào PostgreSQL; CLI hỗ trợ offline cache ETag (~/.allaboutit/cache.json).",
    healthSource: "registry",
  },
];

export const RESERVED_V01_PORTS = [
  { label: "Desktop", port: ":7000" },
  { label: "Mobile", port: ":8000" },
  { label: "Blockchain", port: ":9000" },
] as const;

export function ArchitectureMap() {
  const spotlightRef = useWorkbenchSpotlight<HTMLDivElement>();
  const [selectedId, setSelectedId] = useState<string>(
    ARCHITECTURE_LAYERS[0].id
  );
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [registry, setRegistry] = useState<ActiveRegistryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadTelemetry = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [healthData, registryData] = await Promise.all([
        fetchSystemHealth(),
        fetchActiveRegistry(),
      ]);
      setHealth(healthData);
      setRegistry(registryData);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải trạng thái hệ thống từ Core API."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([fetchSystemHealth(), fetchActiveRegistry()])
      .then(([healthData, registryData]) => {
        if (!active) return;
        setHealth(healthData);
        setRegistry(registryData);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải trạng thái hệ thống từ Core API."
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedLayer =
    ARCHITECTURE_LAYERS.find((layer) => layer.id === selectedId) ??
    ARCHITECTURE_LAYERS[0];

  const activeStackCount = registry?.combinations.length ?? 0;

  return (
    <section
      aria-labelledby="architecture-map-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2
            id="architecture-map-heading"
            className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            {ARCHITECTURE_MAP_COPY.heading}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            {ARCHITECTURE_MAP_COPY.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {RESERVED_V01_PORTS.map((item) => (
            <span
              key={item.port}
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
            >
              <span>v_0.1.0+ {item.label}</span>
              <strong className="text-zinc-900 dark:text-zinc-200">
                {item.port}
              </strong>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 7-Layer Selector Grid */}
        <div
          role="tablist"
          aria-label="7-Layer Architecture Selector"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1"
        >
          {ARCHITECTURE_LAYERS.map((layer, index) => {
            const isSelected = layer.id === selectedLayer.id;
            return (
              <button
                key={layer.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedId(layer.id)}
                style={{ "--stagger-index": index } as CSSProperties}
                className={cn(
                  "workbench-stagger workbench-card-interactive flex min-h-13 cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-left focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none",
                  isSelected
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70"
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold",
                      isSelected
                        ? "bg-white/15 text-white dark:bg-zinc-900/15 dark:text-zinc-900"
                        : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    )}
                  >
                    L{layer.order}
                  </span>
                  <div>
                    <div className="text-sm font-semibold">
                      {layer.shortTitle}
                    </div>
                    <div
                      className={cn(
                        "text-xs",
                        isSelected
                          ? "text-zinc-300 dark:text-zinc-600"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      {layer.networkZone}
                    </div>
                  </div>
                </div>
                <code
                  className={cn(
                    "rounded px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                    isSelected
                      ? "bg-white/15 text-white dark:bg-zinc-900/15 dark:text-zinc-900"
                      : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  )}
                >
                  {layer.lockedPort}
                </code>
              </button>
            );
          })}
        </div>

        {/* Layer Detail + Live Telemetry Panel */}
        <div
          ref={spotlightRef}
          role="tabpanel"
          aria-label={selectedLayer.name}
          className="workbench-spotlight workbench-panel-in flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Layers className="h-5 w-5 text-zinc-700 dark:text-zinc-300" />
                <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {selectedLayer.name}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                <Lock className="h-3 w-3" />
                {selectedLayer.lockedPort}
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <Server className="h-3.5 w-3.5" />
                  <span>{ARCHITECTURE_MAP_COPY.coreTechLabel}</span>
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {selectedLayer.coreTech}
                </dd>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <Network className="h-3.5 w-3.5" />
                  <span>{ARCHITECTURE_MAP_COPY.networkZoneLabel}</span>
                </dt>
                <dd className="mt-1.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {selectedLayer.networkZone}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {ARCHITECTURE_MAP_COPY.dataFlowLabel}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {selectedLayer.dataFlowRule}
              </p>
            </div>
          </div>

          {/* Live Health & Registry Status */}
          <div className="mt-6 border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
                <Activity className="h-3.5 w-3.5" />
                <span>{ARCHITECTURE_MAP_COPY.telemetryHeading}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadTelemetry()}
                disabled={isLoading}
                className="min-h-11 gap-1.5 text-xs"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isLoading && "animate-spin")}
                />
                <span>{ARCHITECTURE_MAP_COPY.refreshLabel}</span>
              </Button>
            </div>

            {isLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading system telemetry"
                className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                <div className="h-16 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-16 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-16 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              </div>
            ) : errorMessage ? (
              <div
                role="alert"
                className="mt-3 flex flex-col items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center dark:border-red-900/60 dark:bg-red-950/30"
              >
                <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadTelemetry()}
                  className="min-h-11 shrink-0 gap-1.5 border-red-300 text-red-700 hover:bg-red-100 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Thử lại</span>
                </Button>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    API &amp; Health
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        health?.status === "ok"
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                      )}
                    />
                    <span>{health?.status ?? "unknown"}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    PostgreSQL / Redis
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Database className="h-3.5 w-3.5 text-zinc-500" />
                    <span>
                      {health?.services.database ?? "down"} /{" "}
                      {health?.services.redis ?? "down"}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Active Registry Stacks
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {activeStackCount > 0
                      ? `${activeStackCount} tổ hợp`
                      : "Chưa đồng bộ (0)"}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
