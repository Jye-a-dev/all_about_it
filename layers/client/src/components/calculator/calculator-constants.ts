import type {
  CalculatorScale,
  EstimateArchitectureResult,
  TrafficTier,
} from "@/types/calculator";
import type { TechStackItem } from "@/types/skills";

export interface ScaleOptionSpec {
  value: CalculatorScale;
  label: string;
  subtitle: string;
  recommendation: string;
  isCompact: boolean;
}

export const SCALE_OPTIONS: readonly ScaleOptionSpec[] = [
  {
    value: "Solo",
    label: "Solo",
    subtitle: "Dự án cá nhân / MVP gọn nhẹ",
    recommendation: "Khuyến nghị Modular Monolith: Client (:5000) + Server (:3000) + PostgreSQL (:5432).",
    isCompact: true,
  },
  {
    value: "ĐAMH",
    label: "ĐAMH",
    subtitle: "Đồ án môn học (<= 3 tầng cốt lõi)",
    recommendation: "Giữ kiến trúc tinh gọn (<= 3 tầng), tránh tách microservices hoặc bật tầng dự phòng nặng.",
    isCompact: true,
  },
  {
    value: "ĐATN",
    label: "ĐATN",
    subtitle: "Đồ án tốt nghiệp (Full 7-Layer + AI RAG)",
    recommendation: "Cho phép Caddy (:80/:443) + Client (:5000) + Server (:3000) + AI (:3100) + DB/Redis.",
    isCompact: false,
  },
  {
    value: "Start Up",
    label: "Start Up",
    subtitle: "Sản phẩm thương mại sẵn sàng mở rộng",
    recommendation: "Đầy đủ 7 tầng cô lập mạng edge_net/data_net, kèm Redis (:6379) và AI Copilot (:3100).",
    isCompact: false,
  },
];

export interface TrafficTierOption {
  value: TrafficTier;
  label: string;
  description: string;
}

export const TRAFFIC_TIER_OPTIONS: readonly TrafficTierOption[] = [
  { value: "low", label: "Low", description: "< 5k req/ngày (Single VPS)" },
  { value: "medium", label: "Medium", description: "5k - 100k req/ngày (Managed DB)" },
  { value: "high", label: "High", description: "> 100k req/ngày (Cluster)" },
];

export interface LayerSlotSpec {
  layer: string;
  layerLabel: string;
  portLabel: string;
  networkZone: string;
  roleDescription: string;
  isReserved?: boolean;
}

export const SELECTABLE_LAYER_SLOTS: readonly LayerSlotSpec[] = [
  {
    layer: "client",
    layerLabel: "Layer 2: Web Portal (Client)",
    portLabel: ":5000",
    networkZone: "edge_net",
    roleDescription: "Giao diện web, gọi API tương đối /api/v1/* qua Caddy.",
  },
  {
    layer: "server",
    layerLabel: "Layer 3: Core API (Server)",
    portLabel: ":3000",
    networkZone: "edge_net / data_net",
    roleDescription: "Xác thực JWT, RBAC, ownership và proxy hạn mức AI.",
  },
  {
    layer: "ai",
    layerLabel: "Layer 4: AI Copilot (AI)",
    portLabel: ":3100",
    networkZone: "data_net — Internal only, qua :3000",
    roleDescription: "FastAPI + pgvector RAG, không nhận kết nối trực tiếp từ trình duyệt.",
  },
  {
    layer: "cli",
    layerLabel: "Layer 7: CLI & 1-Way Sync",
    portLabel: "N/A",
    networkZone: "Local Terminal / Readonly CMS",
    roleDescription: "Công cụ dòng lệnh và đồng bộ 1 chiều từ Google Sheets/Drive.",
  },
  {
    layer: "desktop",
    layerLabel: "Reserved: Desktop",
    portLabel: ":7000",
    networkZone: "v_0.1.0+ Reserved",
    roleDescription: "Ứng dụng Desktop dự phòng mở rộng cho phiên bản sau.",
    isReserved: true,
  },
  {
    layer: "mobile",
    layerLabel: "Reserved: Mobile",
    portLabel: ":8000",
    networkZone: "v_0.1.0+ Reserved",
    roleDescription: "Ứng dụng Mobile dự phòng mở rộng cho phiên bản sau.",
    isReserved: true,
  },
  {
    layer: "blockchain",
    layerLabel: "Reserved: Blockchain",
    portLabel: ":9000",
    networkZone: "v_0.1.0+ Reserved",
    roleDescription: "Dịch vụ Web3/Blockchain dự phòng mở rộng cho phiên bản sau.",
    isReserved: true,
  },
];

export interface FixedTopologyLayerSpec {
  id: string;
  layerLabel: string;
  portLabel: string;
  networkZone: string;
  description: string;
}

export const FIXED_TOPOLOGY_LAYERS: readonly FixedTopologyLayerSpec[] = [
  {
    id: "gateway",
    layerLabel: "Layer 1: Edge Proxy (Caddy)",
    portLabel: ":80 / :443",
    networkZone: "edge_net — Public Entry",
    description: "Cổng vào công khai duy nhất, terminate TLS và flush_interval -1.",
  },
  {
    id: "database",
    layerLabel: "Layer 5: Primary Database (PostgreSQL + pgvector)",
    portLabel: ":5432",
    networkZone: "data_net — Internal only",
    description: "Lưu dữ liệu quan hệ + vector embedding trong mạng nội bộ.",
  },
  {
    id: "redis",
    layerLabel: "Layer 6: Cache & Queue (Redis)",
    portLabel: ":6379",
    networkZone: "data_net — Internal only",
    description: "Cache Registry <150ms, rate-limit và hạn mức AI Copilot.",
  },
];

export function formatEnvPreview(envPreview: Record<string, string>): string {
  const entries = Object.entries(envPreview);
  if (entries.length === 0) {
    return [
      "CL_USER_PORT=5000",
      "SERVER_PORT=3000",
      "POSTGRES_PORT=5432",
      "REDIS_PORT=6379",
    ].join("\n");
  }
  return entries.map(([key, val]) => `${key}=${val}`).join("\n");
}

export function buildMermaidDiagram(
  estimate: EstimateArchitectureResult | null,
  selectedByLayer: Record<string, TechStackItem | undefined>
): string {
  const clientName = selectedByLayer.client?.name ?? "Web Portal";
  const serverName = selectedByLayer.server?.name ?? "Core API";
  const aiName = selectedByLayer.ai?.name ?? "AI Copilot";
  const hasAi =
    Boolean(selectedByLayer.ai) ||
    Boolean(
      estimate?.infrastructureEstimate.containers.some((c) => c.layer === "ai")
    );
  const hasRedis =
    Boolean(
      estimate?.infrastructureEstimate.containers.some(
        (c) => c.layer === "cache" || c.name === "redis"
      )
    ) || !estimate;

  const lines: string[] = [
    "flowchart TD",
    '  Gateway["Layer 1: Edge Proxy Caddy (:80 / :443) [edge_net]"]',
    `  Client["Layer 2: ${clientName} (:5000) [edge_net]"]`,
    `  Server["Layer 3: ${serverName} (:3000) [edge_net / data_net]"]`,
    '  Postgres[("Layer 5: PostgreSQL + pgvector (:5432) [data_net]")]',
    '  CLI["Layer 7: CLI & 1-Way Sync (N/A) [Local Terminal]"]',
    "  Gateway -->|/| Client",
    "  Gateway -->|/api/*| Server",
    "  Client -->|/api/v1/*| Server",
    "  Server --> Postgres",
  ];

  if (hasAi) {
    lines.push(
      `  AI["Layer 4: ${aiName} (:3100) [data_net Internal]"]`,
      "  Server -->|Proxy + Quota| AI",
      "  AI --> Postgres"
    );
  }

  if (hasRedis) {
    lines.push(
      '  Redis[("Layer 6: Redis Cache & Queue (:6379) [data_net]")]',
      "  Server --> Redis"
    );
  }

  if (selectedByLayer.desktop) {
    lines.push(
      `  Desktop["Reserved: ${selectedByLayer.desktop.name} (:7000) [v_0.1.0+]"]`,
      "  Desktop --> Server"
    );
  }
  if (selectedByLayer.mobile) {
    lines.push(
      `  Mobile["Reserved: ${selectedByLayer.mobile.name} (:8000) [v_0.1.0+]"]`,
      "  Mobile --> Server"
    );
  }
  if (selectedByLayer.blockchain) {
    lines.push(
      `  Blockchain["Reserved: ${selectedByLayer.blockchain.name} (:9000) [v_0.1.0+]"]`,
      "  Server --> Blockchain"
    );
  }

  return lines.join("\n");
}
