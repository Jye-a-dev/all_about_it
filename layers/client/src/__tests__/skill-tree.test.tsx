import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SkillTreePage from "@/app/(portal)/learn/skill-tree/page";
import type {
  PaginatedStacksResult,
  SkillNodeDetail,
  SkillTreeResponse,
  UpdateSkillProgressResponse,
} from "@/types/skills";

const mockLoginWithGitHub = vi.fn();
let mockAuthState: {
  role: "GUEST" | "MEMBER";
  isAuthenticated: boolean;
  loginWithGitHub: typeof mockLoginWithGitHub;
  openAuthModal: typeof mockLoginWithGitHub;
} = {
  role: "GUEST",
  isAuthenticated: false,
  loginWithGitHub: mockLoginWithGitHub,
  openAuthModal: mockLoginWithGitHub,
};

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuthState,
}));

const mockFetchSkillTree = vi.fn<() => Promise<SkillTreeResponse>>();
const mockFetchSkillNodeDetail = vi.fn<(id: string) => Promise<SkillNodeDetail>>();
const mockUpdateSkillProgress = vi.fn<
  (nodeId: string, completed: boolean) => Promise<UpdateSkillProgressResponse>
>();
const mockFetchTechStacks = vi.fn<() => Promise<PaginatedStacksResult>>();

vi.mock("@/lib/skills-api", () => ({
  fetchSkillTree: () => mockFetchSkillTree(),
  fetchSkillNodeDetail: (id: string) => mockFetchSkillNodeDetail(id),
  updateSkillProgress: (nodeId: string, completed: boolean) =>
    mockUpdateSkillProgress(nodeId, completed),
  fetchTechStacks: () => mockFetchTechStacks(),
}));

const SAMPLE_TREE: SkillTreeResponse = {
  summary: {
    totalNodes: 3,
    completedNodes: 0,
    progressPercent: 0,
  },
  tracks: [
    {
      track: "Knowledge",
      totalNodes: 2,
      completedNodes: 0,
      progressPercent: 0,
      nodes: [
        {
          id: "node-arch-1",
          slug: "clean-architecture",
          pillar: "Knowledge",
          category: "Architecture",
          title: "Clean Architecture",
          byColor: "Blue",
          sourcePath: "Knowledge/Architecture/clean.md",
          parentId: null,
          sortOrder: 1,
          completed: false,
          updatedAt: null,
          children: [
            {
              id: "node-arch-2",
              slug: "hexagonal-ports",
              pillar: "Knowledge",
              category: "Architecture",
              title: "Hexagonal Ports & Adapters",
              byColor: "Blue",
              sourcePath: "Knowledge/Architecture/hexagonal.md",
              parentId: "node-arch-1",
              sortOrder: 2,
              completed: false,
              updatedAt: null,
              children: [],
            },
          ],
        },
      ],
    },
    {
      track: "Programming_Language",
      totalNodes: 1,
      completedNodes: 0,
      progressPercent: 0,
      nodes: [
        {
          id: "node-ts-1",
          slug: "typescript-strict",
          pillar: "Programming_Language",
          category: "TypeScript",
          title: "TypeScript Strict Mode",
          byColor: "Emerald",
          sourcePath: "Programming_Language/TypeScript/strict.md",
          parentId: null,
          sortOrder: 1,
          completed: false,
          updatedAt: null,
          children: [],
        },
      ],
    },
  ],
};

const SAMPLE_DETAIL: SkillNodeDetail = {
  id: "node-ts-1",
  slug: "typescript-strict",
  pillar: "Programming_Language",
  category: "TypeScript",
  title: "TypeScript Strict Mode",
  byColor: "Emerald",
  sourcePath: "Programming_Language/TypeScript/strict.md",
  contentMd:
    "# TypeScript Strict\n\nBật `strict: true` để kiểm tra kiểu an toàn.\n\n```ts\nconst port: number = 3000;\n```",
  parentId: null,
  sortOrder: 1,
};

const SAMPLE_STACKS: PaginatedStacksResult = {
  items: [
    {
      id: "stack-next",
      slug: "next-template",
      layer: "client",
      name: "Next.js Template",
      language: "TypeScript",
      repoUrl: "https://github.com/allaboutit/next_template",
      defaultPort: 5000,
      byColor: "Emerald",
      archType: "SSR",
      scaleTags: ["Solo", "ĐATN"],
      ratingScore: 95,
      status: "APPROVED",
      isActive: true,
    },
  ],
  meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
};

describe("SCR-02 Skill Tree Page (/learn/skill-tree)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      role: "GUEST",
      isAuthenticated: false,
      loginWithGitHub: mockLoginWithGitHub,
      openAuthModal: mockLoginWithGitHub,
    };
    mockFetchSkillNodeDetail.mockResolvedValue(SAMPLE_DETAIL);
    mockFetchTechStacks.mockResolvedValue(SAMPLE_STACKS);
  });

  it("renders Loading Skeleton, Empty State, and Error + Retry recovery", async () => {
    let resolveTree!: (val: SkillTreeResponse) => void;
    mockFetchSkillTree.mockReturnValueOnce(
      new Promise<SkillTreeResponse>((res) => {
        resolveTree = res;
      })
    );

    const { unmount } = render(<SkillTreePage />);
    expect(screen.getByLabelText("Đang tải Skill Tree")).toBeInTheDocument();

    resolveTree({
      summary: { totalNodes: 0, completedNodes: 0, progressPercent: 0 },
      tracks: [],
    });

    await waitFor(() => {
      expect(
        screen.getByText("Chưa có dữ liệu Skill Tree trong hệ thống")
      ).toBeInTheDocument();
    });
    unmount();

    mockFetchSkillTree.mockRejectedValueOnce(new Error("Network error"));
    mockFetchSkillTree.mockResolvedValueOnce(SAMPLE_TREE);

    render(<SkillTreePage />);
    await waitFor(() => {
      expect(screen.getByText("Không thể tải cây kỹ năng")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText("Clean Architecture")).toBeInTheDocument();
      expect(screen.getByText("Hexagonal Ports & Adapters")).toBeInTheDocument();
    });
  });

  it("filters by pillar, byColor, and search query", async () => {
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    render(<SkillTreePage />);

    await waitFor(() => {
      expect(screen.getByText("Clean Architecture")).toBeInTheDocument();
      expect(screen.getByText("TypeScript Strict Mode")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("tab", { name: /Programming Language/i })
    );
    expect(screen.queryByText("Clean Architecture")).not.toBeInTheDocument();
    expect(screen.getByText("TypeScript Strict Mode")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Tất cả/i }));
    expect(screen.getByText("Clean Architecture")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Lọc màu Blue/i }));
    expect(screen.getByText("Clean Architecture")).toBeInTheDocument();
    expect(screen.queryByText("TypeScript Strict Mode")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Xóa lọc màu/i }));
    fireEvent.change(screen.getByLabelText("Tìm kiếm kỹ năng"), {
      target: { value: "Hexagonal" },
    });

    await waitFor(() => {
      expect(
        screen.getByText("Hexagonal Ports & Adapters")
      ).toBeInTheDocument();
      expect(
        screen.queryByText("TypeScript Strict Mode")
      ).not.toBeInTheDocument();
    });
  });

  it("opens Slide-over Drawer on node click, renders Markdown and related Tech Stacks", async () => {
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    render(<SkillTreePage />);

    await waitFor(() => {
      expect(screen.getByText("TypeScript Strict Mode")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("TypeScript Strict Mode"));

    await waitFor(() => {
      expect(mockFetchSkillNodeDetail).toHaveBeenCalledWith("typescript-strict");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText("TypeScript Strict")).toBeInTheDocument();
      expect(screen.getByText("Next.js Template")).toBeInTheDocument();
    });

    const calcLink = screen.getByRole("link", { name: /Mở Calculator/i });
    expect(calcLink).toHaveAttribute(
      "href",
      "/calculator?stack=next-template"
    );

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("prevents GUEST from calling PUT /api/v1/skills/progress and prompts GitHub login", async () => {
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    render(<SkillTreePage />);

    await waitFor(() => {
      expect(screen.getByText("Clean Architecture")).toBeInTheDocument();
    });

    const guestBtn = screen.getByRole("button", {
      name: /Đăng nhập để đánh dấu Clean Architecture/i,
    });
    fireEvent.click(guestBtn);

    expect(mockLoginWithGitHub).toHaveBeenCalledTimes(1);
    expect(mockUpdateSkillProgress).not.toHaveBeenCalled();
  });

  it("supports MEMBER Optimistic UI progress toggle and rolls back on API failure", async () => {
    mockAuthState = {
      role: "MEMBER",
      isAuthenticated: true,
      loginWithGitHub: mockLoginWithGitHub,
      openAuthModal: mockLoginWithGitHub,
    };
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    mockUpdateSkillProgress.mockResolvedValueOnce({
      nodeId: "node-arch-1",
      completed: true,
      updatedAt: new Date().toISOString(),
      summary: { totalNodes: 3, completedNodes: 1, progressPercent: 33.33 },
    });

    render(<SkillTreePage />);

    await waitFor(() => {
      expect(screen.getByText("0 / 3 nodes (0%)")).toBeInTheDocument();
    });

    const markBtn = screen.getByRole("button", {
      name: /Đánh dấu hoàn thành Clean Architecture/i,
    });
    fireEvent.click(markBtn);

    await waitFor(() => {
      expect(screen.getByText("1 / 3 nodes (33.33%)")).toBeInTheDocument();
      expect(mockUpdateSkillProgress).toHaveBeenCalledWith("node-arch-1", true);
    });

    mockUpdateSkillProgress.mockRejectedValueOnce(new Error("Server 500"));
    const unmarkBtn = screen.getByRole("button", {
      name: /Bỏ đánh dấu hoàn thành Clean Architecture/i,
    });
    fireEvent.click(unmarkBtn);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Server 500");
      expect(screen.getByText("1 / 3 nodes (33.33%)")).toBeInTheDocument();
    });
  });
});
