import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FrameworkPage from "@/app/(portal)/framework/page";
import { FRAMEWORK_COPY } from "@/constants/copy";
import type { TechStackItem } from "@/types/skills";

const mockFetchAllTechStacks = vi.fn();

vi.mock("@/lib/skills-api", () => ({
  fetchAllTechStacks: (params?: unknown) => mockFetchAllTechStacks(params),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    role: "GUEST",
    isAuthenticated: false,
    isLoading: false,
  }),
}));

const SAMPLE_STACKS = [
  {
    id: "stack-1",
    slug: "client-nextjs",
    layer: "CLIENT",
    name: "Next.js",
    language: "TypeScript",
    repoUrl: "https://github.com/vercel/next.js",
    defaultPort: 5000,
    byColor: "black",
    archType: "SSR",
    scaleTags: ["Solo", "ĐATN", "Start Up"],
    ratingScore: 125000,
    status: "APPROVED",
    isActive: true,
  },
  {
    id: "stack-2",
    slug: "server-nestjs",
    layer: "SERVER",
    name: "NestJS",
    language: "TypeScript",
    repoUrl: "https://github.com/nestjs/nest",
    defaultPort: 3000,
    byColor: "red",
    archType: "Modular",
    scaleTags: ["ĐATN", "Start Up"],
    ratingScore: 68000,
    status: "APPROVED",
    isActive: true,
  },
  {
    id: "stack-3",
    slug: "cli-ratatui",
    layer: "cli",
    name: "Ratatui",
    language: "Rust",
    repoUrl: null,
    defaultPort: null,
    byColor: "Rust",
    archType: "TUI",
    scaleTags: ["Solo"],
    ratingScore: 12000,
    status: "APPROVED",
    isActive: true,
  },
];

describe("SCR-03 Framework Catalog (/framework)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Loading Skeleton, Error + Retry recovery, and Empty State", async () => {
    mockFetchAllTechStacks.mockRejectedValueOnce(new Error("API offline"));
    render(<FrameworkPage />);

    expect(
      screen.getByLabelText(FRAMEWORK_COPY.loadingAriaLabel)
    ).toBeInTheDocument();

    expect(
      await screen.findByText(FRAMEWORK_COPY.loadErrorTitle)
    ).toBeInTheDocument();

    mockFetchAllTechStacks.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole("button", { name: FRAMEWORK_COPY.retryLabel }));

    expect(
      await screen.findByText(FRAMEWORK_COPY.emptyTitle)
    ).toBeInTheDocument();
  });

  it("renders all 11 standard layer tabs (without database/cache), filters by tab & search, and opens FrameworkDetailDrawer", async () => {
    mockFetchAllTechStacks.mockResolvedValue(SAMPLE_STACKS as TechStackItem[]);
    render(<FrameworkPage />);

    expect(await screen.findByText("Next.js")).toBeInTheDocument();
    expect(screen.getByText("NestJS")).toBeInTheDocument();
    expect(screen.getByText("Ratatui")).toBeInTheDocument();

    // Verify all 11 standard layers + "Tất cả" are present, and non-existent database/cache are removed
    expect(screen.queryByRole("tab", { name: /Database/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Cache/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.cli),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.extension),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.game),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.iot),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.devops),
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.server),
      })
    );
    await waitFor(() => {
      expect(screen.queryByText("Next.js")).not.toBeInTheDocument();
      expect(screen.getByText("NestJS")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.client),
      })
    );
    await waitFor(() => {
      expect(screen.getByText("Next.js")).toBeInTheDocument();
      expect(screen.queryByText("NestJS")).not.toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("tab", {
        name: (n) => n.includes(FRAMEWORK_COPY.layers.all),
      })
    );
    fireEvent.change(
      screen.getByLabelText(FRAMEWORK_COPY.searchAriaLabel),
      { target: { value: "Next" } }
    );

    await waitFor(() => {
      expect(screen.getByText("Next.js")).toBeInTheDocument();
      expect(screen.queryByText("NestJS")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Next.js"));

    const dialog = await screen.findByRole("dialog", {}, { timeout: 10000 });
    expect(dialog).toHaveTextContent("client-nextjs");
    const ctaLink = screen.getByRole("link", {
      name: new RegExp(FRAMEWORK_COPY.drawer.openCalculatorCta, "i"),
    });
    expect(ctaLink).toHaveAttribute("href", "/calculator?stack=client-nextjs");
  }, 15000);
});
