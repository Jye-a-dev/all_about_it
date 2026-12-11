import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LanguageDetailPage from "@/app/(portal)/programing_language/[language]/page";
import ProgramingLanguagePage from "@/app/(portal)/programing_language/page";
import type {
  PaginatedStacksResult,
  SkillNodeDetail,
  SkillTreeResponse,
} from "@/types/skills";

const mockFetchSkillTree = vi.fn<() => Promise<SkillTreeResponse>>();
const mockFetchSkillNodeDetail = vi.fn<(id: string) => Promise<SkillNodeDetail>>();
const mockFetchTechStacks = vi.fn<() => Promise<PaginatedStacksResult>>();

vi.mock("next/navigation", () => ({
  useParams: () => ({ language: "python" }),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    role: "GUEST",
    isAuthenticated: false,
    isLoading: false,
  }),
}));

vi.mock("@/lib/skills-api", () => ({
  fetchSkillTree: () => mockFetchSkillTree(),
  fetchSkillNodeDetail: (id: string) => mockFetchSkillNodeDetail(id),
  fetchTechStacks: () => mockFetchTechStacks(),
}));

const SAMPLE_TREE: SkillTreeResponse = {
  summary: {
    totalNodes: 2,
    completedNodes: 0,
    progressPercent: 0,
  },
  tracks: [
    {
      track: "Programming_Language",
      totalNodes: 2,
      completedNodes: 0,
      progressPercent: 0,
      nodes: [
        {
          id: "node-py-1",
          slug: "programming-language-python-starter-bien-01",
          pillar: "Programming_Language",
          category: "Python",
          title: "Biến và phép gán",
          byColor: null,
          sourcePath:
            "Programming_Language/Python/AllAboutPython/Starter/Biến & Kiểu dữ liệu/01-bien",
          parentId: null,
          sortOrder: 1,
          completed: false,
          updatedAt: null,
          level: "Starter",
          topic: "Biến & Kiểu dữ liệu",
          summary: "Hiểu cách khai báo biến trong Python",
          practiceNote: "Thử gán int, float, str",
          referenceUrl: "https://github.com/example/python-vars",
          orderIndex: 1,
          children: [],
        },
        {
          id: "node-py-2",
          slug: "programming-language-python-starter-chuoi-02",
          pillar: "Programming_Language",
          category: "Python",
          title: "Xử lý f-string",
          byColor: null,
          sourcePath:
            "Programming_Language/Python/AllAboutPython/Starter/Xử lý Chuỗi/02-f-string",
          parentId: null,
          sortOrder: 2,
          completed: false,
          updatedAt: null,
          level: "Starter",
          topic: "Xử lý Chuỗi",
          summary: "Format chuỗi với f-string",
          practiceNote: null,
          referenceUrl: null,
          orderIndex: 2,
          children: [],
        },
      ],
    },
  ],
};

const SAMPLE_DETAIL: SkillNodeDetail = {
  id: "node-py-1",
  slug: "programming-language-python-starter-bien-01",
  pillar: "Programming_Language",
  category: "Python",
  title: "Biến và phép gán",
  byColor: null,
  sourcePath:
    "Programming_Language/Python/AllAboutPython/Starter/Biến & Kiểu dữ liệu/01-bien",
  contentMd: "## Mục tiêu bài học\nHiểu cách khai báo biến trong Python",
  parentId: null,
  sortOrder: 1,
  level: "Starter",
  topic: "Biến & Kiểu dữ liệu",
  summary: "Hiểu cách khai báo biến trong Python",
  practiceNote: "Thử gán int, float, str",
  referenceUrl: "https://github.com/example/python-vars",
  orderIndex: 1,
};

const SAMPLE_STACKS: PaginatedStacksResult = {
  items: [],
  meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
};

describe("Programing Language Page (/programing_language)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

    const { unmount } = render(<ProgramingLanguagePage />);
    expect(
      screen.getByLabelText("Đang tải cẩm nang ngôn ngữ lập trình")
    ).toBeInTheDocument();

    resolveTree({
      summary: { totalNodes: 0, completedNodes: 0, progressPercent: 0 },
      tracks: [],
    });

    await waitFor(() => {
      expect(screen.getAllByText("Đang cập nhật").length).toBeGreaterThan(0);
    });
    unmount();

    mockFetchSkillTree.mockRejectedValueOnce(new Error("Network error"));
    mockFetchSkillTree.mockResolvedValueOnce(SAMPLE_TREE);

    render(<ProgramingLanguagePage />);
    await waitFor(() => {
      expect(
        screen.getByText("Không thể tải cây tri thức")
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Thử lại/i }));
    await waitFor(() => {
      expect(screen.getByText("Python")).toBeInTheDocument();
    });
  });

  it("renders separate language page without personalization UI", async () => {
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    render(<LanguageDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Python" })).toBeInTheDocument();
      expect(screen.getAllByText("Starter").length).toBeGreaterThan(0);
      expect(screen.getByText("Biến & Kiểu dữ liệu")).toBeInTheDocument();
      expect(screen.getByText("Biến và phép gán")).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/Tiến độ tự học của bạn/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Đánh dấu/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/skills:progress/i)).not.toBeInTheDocument();
  });

  it("opens lesson detail drawer with breadcrumb, goal, practice note, and GitHub link", async () => {
    mockFetchSkillTree.mockResolvedValue(SAMPLE_TREE);
    render(<LanguageDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Biến và phép gán")).toBeInTheDocument();
    });

    const detailButtons = screen.getAllByRole("button", { name: "Chi tiết" });
    fireEvent.click(detailButtons[0]!);

    await waitFor(
      () => {
        expect(mockFetchSkillNodeDetail).toHaveBeenCalledWith(
          "programming-language-python-starter-bien-01"
        );
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(screen.getByText("Mục tiêu bài học")).toBeInTheDocument();
        expect(screen.getByText("Gợi ý thực hành")).toBeInTheDocument();
        expect(screen.getByText("Thử gán int, float, str")).toBeInTheDocument();
        expect(
          screen.getByRole("link", { name: /Mở mã nguồn trên GitHub/i })
        ).toHaveAttribute("href", "https://github.com/example/python-vars");
      },
      { timeout: 4000 }
    );

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
