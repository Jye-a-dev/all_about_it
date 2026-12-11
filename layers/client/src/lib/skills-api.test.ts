import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAllTechStacks } from "@/lib/skills-api";
import type { PaginatedStacksResult, TechStackItem } from "@/types/skills";

const mockApiFetch = vi.fn();

vi.mock("@/lib/api-client", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

function makeItem(index: number, layer = "client"): TechStackItem {
  return {
    id: `id-${index}`,
    slug: `${layer}-stack-${index}`,
    layer,
    name: `Stack ${index}`,
    language: "TypeScript",
    repoUrl: null,
    defaultPort: null,
    byColor: null,
    archType: null,
    scaleTags: [],
    ratingScore: 9,
    status: "APPROVED",
    isActive: true,
  };
}

describe("fetchAllTechStacks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("concatenates all pages (6 pages = 550 items) and deduplicates without losing records", async () => {
    const pages: PaginatedStacksResult[] = [
      {
        items: Array.from({ length: 100 }, (_, i) => makeItem(i + 1, "ai")),
        meta: { page: 1, limit: 100, total: 550, totalPages: 6 },
      },
      {
        items: Array.from({ length: 100 }, (_, i) => makeItem(100 + i + 1, "client")),
        meta: { page: 2, limit: 100, total: 550, totalPages: 6 },
      },
      {
        items: Array.from({ length: 100 }, (_, i) => makeItem(200 + i + 1, "server")),
        meta: { page: 3, limit: 100, total: 550, totalPages: 6 },
      },
      {
        items: Array.from({ length: 100 }, (_, i) => makeItem(300 + i + 1, "mobile")),
        meta: { page: 4, limit: 100, total: 550, totalPages: 6 },
      },
      {
        items: Array.from({ length: 100 }, (_, i) => makeItem(400 + i + 1, "desktop")),
        meta: { page: 5, limit: 100, total: 550, totalPages: 6 },
      },
      {
        // Include 1 duplicate from page 1 plus 50 new items -> total unique 550
        items: [
          makeItem(1, "ai"),
          ...Array.from({ length: 50 }, (_, i) => makeItem(500 + i + 1, "devops")),
        ],
        meta: { page: 6, limit: 100, total: 550, totalPages: 6 },
      },
    ];

    mockApiFetch.mockImplementation((path: string) => {
      const url = new URL(path, "http://localhost");
      const pageNum = Number(url.searchParams.get("page") ?? "1");
      return Promise.resolve({
        success: true,
        data: pages[pageNum - 1],
      });
    });

    const items = await fetchAllTechStacks();

    expect(mockApiFetch).toHaveBeenCalledTimes(6);
    expect(items).toHaveLength(550);
    expect(items.some((s) => s.layer === "client")).toBe(true);
    expect(items.some((s) => s.layer === "server")).toBe(true);
    expect(items.some((s) => s.layer === "devops")).toBe(true);
  });
});
