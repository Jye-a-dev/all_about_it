import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalculatorPage from "@/app/(portal)/calculator/page";
import type { Role } from "@/config/rbac.config";
import type {
  CalculatorRegistryResponse,
  CreatePresetRequest,
  EstimateArchitectureRequest,
  EstimateArchitectureResult,
  PresetRecord,
  ValidatedCombination,
} from "@/types/calculator";
import type { PaginatedStacksResult } from "@/types/skills";

let mockSearchParamsValue = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mockSearchParamsValue),
}));

const mockLoginWithGitHub = vi.fn();
let mockAuthState: {
  role: Role;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginWithGitHub: () => void;
} = {
  role: "GUEST",
  isAuthenticated: false,
  isLoading: false,
  loginWithGitHub: mockLoginWithGitHub,
};

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuthState,
}));

const mockFetchRegistry = vi.fn<() => Promise<CalculatorRegistryResponse>>();
const mockFetchStacks = vi.fn<() => Promise<PaginatedStacksResult>>();
const mockFetchCombinations = vi.fn<() => Promise<ValidatedCombination[]>>();
const mockEstimateArchitecture =
  vi.fn<
    (payload: EstimateArchitectureRequest) => Promise<EstimateArchitectureResult>
  >();
const mockCreatePreset =
  vi.fn<(payload: CreatePresetRequest) => Promise<PresetRecord>>();

vi.mock("@/lib/calculator-api", () => ({
  fetchCalculatorRegistry: () => mockFetchRegistry(),
  fetchCalculatorStacks: () => mockFetchStacks(),
  fetchCalculatorCombinations: () => mockFetchCombinations(),
  estimateArchitecture: (payload: EstimateArchitectureRequest) =>
    mockEstimateArchitecture(payload),
  createPreset: (payload: CreatePresetRequest) => mockCreatePreset(payload),
}));

const SAMPLE_REGISTRY: CalculatorRegistryResponse = {
  versionHash: "abc123456789def",
  syncedAt: "2026-12-10T00:00:00.000Z",
  combinations: [
    {
      field: "SaaS",
      name: "Modern SaaS Modular",
      explain: "Client Next.js + Server NestJS + FastAPI AI",
      formula: "client-nextjs + server-nestjs + ai-fastapi",
      scale: "ĐATN",
      startUp: "Yes",
      damh: "Yes",
      datn: "Yes",
    },
  ],
  notes: { colors: [], terms: [] },
  tutorial: [],
  calculator: [],
};

const SAMPLE_STACKS: PaginatedStacksResult = {
  items: [
    {
      id: "st-1",
      slug: "client-nextjs",
      layer: "client",
      name: "Next.js App Router",
      language: "TypeScript",
      repoUrl: "https://github.com/vercel/next.js",
      defaultPort: 5000,
      byColor: "Blue",
      archType: "SSR",
      scaleTags: ["Solo", "ĐAMH", "ĐATN", "Start Up"],
      ratingScore: 95,
      status: "APPROVED",
      isActive: true,
    },
    {
      id: "st-2",
      slug: "server-nestjs",
      layer: "server",
      name: "NestJS Modular",
      language: "TypeScript",
      repoUrl: "https://github.com/nestjs/nest",
      defaultPort: 3000,
      byColor: "Red",
      archType: "Modular Monolith",
      scaleTags: ["Solo", "ĐAMH", "ĐATN", "Start Up"],
      ratingScore: 94,
      status: "APPROVED",
      isActive: true,
    },
    {
      id: "st-3",
      slug: "ai-fastapi",
      layer: "ai",
      name: "FastAPI RAG",
      language: "Python",
      repoUrl: "https://github.com/tiangolo/fastapi",
      defaultPort: 3100,
      byColor: "Emerald",
      archType: "RAG",
      scaleTags: ["ĐATN", "Start Up"],
      ratingScore: 92,
      status: "APPROVED",
      isActive: true,
    },
  ],
  meta: { page: 1, limit: 100, total: 3, totalPages: 1 },
};

const SAMPLE_ESTIMATE: EstimateArchitectureResult = {
  scale: "ĐATN",
  field: "SaaS",
  domain: null,
  trafficTier: "low",
  selectedStacks: [
    {
      slug: "client-nextjs",
      layer: "client",
      name: "Next.js App Router",
      language: "TypeScript",
      defaultPort: 5000,
      ratingScore: 95,
      archType: "SSR",
    },
  ],
  compatibility: {
    score: 85,
    conflicts: [],
    warnings: [
      {
        code: "AI_WITHOUT_SERVER",
        severity: "warning",
        layer: "ai",
        message: "AI Copilot (:3100) requires Server Core API (:3000).",
      },
    ],
  },
  overEngineeringWarnings: [
    {
      code: "OVER_ENGINEERING_TOO_MANY_LAYERS",
      severity: "warning",
      message: 'Scale "Solo" selected 4 distinct layers (> 3).',
      suggestion: "Prefer a lean Modular Monolith.",
    },
  ],
  recommendedCombinations: [],
  recommendedStacks: [
    {
      slug: "server-nestjs",
      layer: "server",
      name: "NestJS Modular",
      language: "TypeScript",
      defaultPort: 3000,
      ratingScore: 94,
      archType: "Modular Monolith",
    },
  ],
  infrastructureEstimate: {
    architecturePattern:
      "Caddy Edge (:80/443) + Core Services (Client :5000, Server :3000, AI :3100) + PostgreSQL (:5432) + Redis (:6379)",
    containers: [
      { name: "caddy", layer: "gateway", port: 80, role: "Reverse Proxy" },
      { name: "cl_user", layer: "client", port: 5000, role: "CLIENT service" },
      { name: "server", layer: "server", port: 3000, role: "SERVER service" },
      { name: "ai", layer: "ai", port: 3100, role: "AI service" },
      { name: "postgres", layer: "data", port: 5432, role: "PostgreSQL" },
      { name: "redis", layer: "cache", port: 6379, role: "Redis" },
    ],
    estimatedMonthlyCostUsd: { min: 15, max: 40 },
    recommendedHosting: "Single VPS (2 vCPU / 4GB RAM)",
    envPreview: {
      CL_USER_PORT: "5000",
      SERVER_PORT: "3000",
      AI_PORT: "3100",
      POSTGRES_PORT: "5432",
      REDIS_PORT: "6379",
    },
  },
  cliCommand:
    'npx allaboutit init --name my-allaboutit-app --scale "ĐATN" --stack client-nextjs',
  cached: false,
};

describe("CalculatorPage (SCR-03)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsValue = "";
    mockAuthState = {
      role: "GUEST",
      isAuthenticated: false,
      isLoading: false,
      loginWithGitHub: mockLoginWithGitHub,
    };
    mockFetchRegistry.mockResolvedValue(SAMPLE_REGISTRY);
    mockFetchStacks.mockResolvedValue(SAMPLE_STACKS);
    mockFetchCombinations.mockResolvedValue(SAMPLE_REGISTRY.combinations);
    mockEstimateArchitecture.mockResolvedValue(SAMPLE_ESTIMATE);
    mockCreatePreset.mockResolvedValue({
      id: "preset-1",
      ownerId: "user-1",
      title: "My SaaS Preset",
      field: "SaaS",
      domain: null,
      scale: "ĐATN",
      selectedLayersJson: { client: "client-nextjs" },
      generatedEnv: "CL_USER_PORT=5000",
      createdAt: "2026-12-10T00:00:00.000Z",
      updatedAt: "2026-12-10T00:00:00.000Z",
    });

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("shows loading skeleton, then error + retry, and recovers on retry", async () => {
    mockFetchStacks.mockRejectedValueOnce(new Error("Network timeout"));
    render(<CalculatorPage />);

    expect(screen.getByLabelText("Đang tải Calculator")).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText("Không thể tải dữ liệu Calculator")
      ).toBeInTheDocument();
    });

    mockFetchStacks.mockResolvedValueOnce(SAMPLE_STACKS);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText("Next.js App Router")).toBeInTheDocument();
    });
  });

  it("shows empty state guiding admin sync when stacks and combinations are empty", async () => {
    mockFetchRegistry.mockResolvedValue({
      ...SAMPLE_REGISTRY,
      combinations: [],
    });
    mockFetchStacks.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
    });
    mockFetchCombinations.mockResolvedValue([]);

    render(<CalculatorPage />);

    await waitFor(() => {
      expect(
        screen.getByText("Chưa có dữ liệu TechStack hoặc Tổ hợp trong hệ thống")
      ).toBeInTheDocument();
    });
    expect(screen.getByText("POST /api/v1/admin/sync")).toBeInTheDocument();
  });

  it("defaults to 2 core layers (Client & Server), allows adding/removing layers and pre-fills ?stack=", async () => {
    mockSearchParamsValue = "stack=client-nextjs";
    render(<CalculatorPage />);

    await waitFor(() => {
      expect(
        screen.getByText("Đang chọn: Next.js App Router (client-nextjs)")
      ).toBeInTheDocument();
    });

    expect(screen.getByTestId("layer-slot-client")).toBeInTheDocument();
    expect(screen.getByTestId("layer-slot-server")).toBeInTheDocument();
    expect(screen.queryByTestId("layer-slot-database")).not.toBeInTheDocument();
    expect(screen.queryByTestId("layer-slot-desktop")).not.toBeInTheDocument();

    const resultsSection = await screen.findByLabelText(
      "Kết quả Phân tích Kiến trúc"
    );
    expect(resultsSection).toHaveTextContent(":80 / :443");
    expect(resultsSection).toHaveTextContent(":5000");
    expect(resultsSection).toHaveTextContent(":3000");

    // Add Database layer via CustomSelect
    fireEvent.click(
      screen.getByRole("combobox", { name: "Thêm tầng kiến trúc" })
    );
    fireEvent.click(
      screen.getByRole("option", { name: /Database \(PostgreSQL \+ pgvector\)/i })
    );

    expect(screen.getByTestId("layer-slot-database")).toBeInTheDocument();
    expect(resultsSection).toHaveTextContent(":5432");

    // Remove Database layer
    fireEvent.click(
      screen.getByRole("button", { name: /Gỡ tầng Database/i })
    );
    expect(screen.queryByTestId("layer-slot-database")).not.toBeInTheDocument();
  });

  it("supports CustomSelect, slot-first drag-and-drop, combinations auto-expand, Mermaid and CLI/.env tabs", async () => {
    render(<CalculatorPage />);

    await waitFor(() => {
      expect(screen.getByTestId("layer-slot-server")).toBeInTheDocument();
    });

    // Select via CustomSelect on Server slot
    fireEvent.click(
      screen.getByRole("combobox", { name: /Chọn stack cho Server/i })
    );
    fireEvent.click(
      screen.getByRole("option", { name: /NestJS Modular/i })
    );
    expect(
      screen.getByText("Đang chọn: NestJS Modular (server-nestjs)")
    ).toBeInTheDocument();

    // Clear and re-assign via drag-and-drop
    fireEvent.click(
      screen.getByRole("button", { name: /Bỏ chọn Server/i })
    );
    fireEvent.click(screen.getByTestId("layer-slot-server"));

    await waitFor(() => {
      expect(screen.getByTestId("stack-card-server-nestjs")).toBeInTheDocument();
    });

    const dataTransferStore: Record<string, string> = {};
    const mockDataTransfer = {
      setData: (type: string, val: string) => {
        dataTransferStore[type] = val;
      },
      getData: (type: string) => dataTransferStore[type] ?? "",
      effectAllowed: "copy",
      dropEffect: "copy",
    };

    fireEvent.dragStart(screen.getByTestId("stack-card-server-nestjs"), {
      dataTransfer: mockDataTransfer,
    });
    fireEvent.dragOver(screen.getByTestId("layer-slot-server"), {
      dataTransfer: mockDataTransfer,
    });
    fireEvent.drop(screen.getByTestId("layer-slot-server"), {
      dataTransfer: mockDataTransfer,
    });

    expect(
      screen.getByText("Đang chọn: NestJS Modular (server-nestjs)")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /ĐATN/i }));

    await waitFor(() => {
      expect(mockEstimateArchitecture).toHaveBeenCalledWith(
        expect.objectContaining({
          scale: "ĐATN",
          stackSlugs: expect.arrayContaining(["server-nestjs"]),
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Điểm tương thích: 85\/100/)).toBeInTheDocument();
      expect(
        screen.getByText(/OVER_ENGINEERING_TOO_MANY_LAYERS/)
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Mermaid \(flowchart TD\)/i })
    );
    expect(
      screen.getByText(/Layer 1: Edge Proxy Caddy \(:80 \/ :443\)/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Lệnh CLI/i }));
    fireEvent.click(screen.getByRole("button", { name: /Copy CLI/i }));
    await waitFor(() => {
      expect(screen.getByText("Copied!")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Cấu hình \.env/i }));
    expect(screen.getByText(/CL_USER_PORT=5000/)).toBeInTheDocument();

    // Combination auto-expands AI layer
    fireEvent.click(screen.getByRole("button", { name: /Tổ hợp mẫu/i }));
    expect(
      await screen.findByText("Modern SaaS Modular", {}, { timeout: 4000 })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Áp dụng tổ hợp/i }));
    expect(screen.getByTestId("layer-slot-ai")).toBeInTheDocument();
    expect(
      screen.getByText("Đang chọn: FastAPI RAG (ai-fastapi)")
    ).toBeInTheDocument();
  });

  it("prompts GUEST to sign in with GitHub instead of calling POST /api/v1/presets", async () => {
    render(<CalculatorPage />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Lưu Preset/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Lưu Preset/i }));
    expect(
      screen.getByText(/Đăng nhập GitHub để lưu Preset kiến trúc cá nhân/i)
    ).toBeInTheDocument();
    expect(mockCreatePreset).not.toHaveBeenCalled();
  });

  it("allows MEMBER to save preset via POST /api/v1/presets", async () => {
    mockAuthState = {
      role: "MEMBER",
      isAuthenticated: true,
      isLoading: false,
      loginWithGitHub: mockLoginWithGitHub,
    };
    mockSearchParamsValue = "stack=client-nextjs";

    render(<CalculatorPage />);

    await waitFor(() => {
      expect(
        screen.getByText("Đang chọn: Next.js App Router (client-nextjs)")
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Lưu Preset/i }));

    const titleInput = screen.getByLabelText(/Tên Preset/i);
    fireEvent.change(titleInput, { target: { value: "My SaaS Preset" } });
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận lưu/i }));

    await waitFor(() => {
      expect(mockCreatePreset).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "My SaaS Preset",
          scale: "Solo",
          selectedLayersJson: { client: "client-nextjs" },
        })
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Đã lưu Preset “My SaaS Preset” thành công!/i)
      ).toBeInTheDocument();
    });
  });
});
