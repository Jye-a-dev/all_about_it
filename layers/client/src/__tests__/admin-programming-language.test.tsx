import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminProgrammingLanguagePage from "@/app/(admin)/admin/programming_language/page";

const mockRedirect = vi.fn();
const mockFetchSkillTree = vi.fn();
const mockFetchSkillNodeDetail = vi.fn();
const mockUpdateAdminSkillNode = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("@/lib/skills-api", () => ({
  fetchSkillTree: () => mockFetchSkillTree(),
  fetchSkillNodeDetail: (id: string) => mockFetchSkillNodeDetail(id),
  updateAdminSkillNode: (id: string, payload: unknown) =>
    mockUpdateAdminSkillNode(id, payload),
}));

describe("Admin Programming Language Page (/admin/programming_language)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders filters, lesson list, locked Drive fields, and saves detail via LessonDetailDrawer", async () => {
    mockFetchSkillTree.mockResolvedValue({
      summary: { totalNodes: 2, completedNodes: 0, progressPercent: 0 },
      tracks: [
        {
          track: "Programming_Language",
          totalNodes: 2,
          completedNodes: 0,
          progressPercent: 0,
          nodes: [
            {
              id: "node-1",
              slug: "python-starter-1",
              pillar: "Programming_Language",
              category: "Python",
              title: "Khai báo biến & Ép kiểu dữ liệu",
              byColor: null,
              sourcePath: "Programming_Language/Python/Starter/1.md",
              parentId: null,
              sortOrder: 1,
              completed: false,
              updatedAt: null,
              level: "Starter",
              topic: "Biến & Kiểu dữ liệu",
              summary: null,
              practiceNote: null,
              referenceUrl: "https://github.com/org/python-starter",
              isAdminEdited: false,
              children: [],
            },
            {
              id: "node-2",
              slug: "java-better-1",
              pillar: "Programming_Language",
              category: "Java",
              title: "OOP Kế thừa",
              byColor: null,
              sourcePath: "Programming_Language/Java/Better/1.md",
              parentId: null,
              sortOrder: 1001,
              completed: false,
              updatedAt: null,
              level: "Better",
              topic: "OOP",
              summary: "Hiểu kế thừa",
              practiceNote: "Viết class Animal",
              referenceUrl: null,
              isAdminEdited: true,
              children: [],
            },
          ],
        },
      ],
    });

    mockFetchSkillNodeDetail.mockResolvedValue({
      id: "node-1",
      slug: "python-starter-1",
      pillar: "Programming_Language",
      category: "Python",
      title: "Khai báo biến & Ép kiểu dữ liệu",
      byColor: null,
      sourcePath: "Programming_Language/Python/Starter/1.md",
      contentMd: "---\nlevel: Starter\n---\n",
      parentId: null,
      sortOrder: 1,
      level: "Starter",
      topic: "Biến & Kiểu dữ liệu",
      summary: null,
      practiceNote: null,
      referenceUrl: "https://github.com/org/python-starter",
      isAdminEdited: false,
    });

    mockUpdateAdminSkillNode.mockResolvedValue({ id: "node-1" });

    render(<AdminProgrammingLanguagePage />);

    await waitFor(() => {
      expect(
        screen.getByText("Khai báo biến & Ép kiểu dữ liệu")
      ).toBeInTheDocument();
      expect(screen.getByText("OOP Kế thừa")).toBeInTheDocument();
    });

    // Filter by language Python
    fireEvent.change(screen.getByLabelText("Lọc theo ngôn ngữ"), {
      target: { value: "Python" },
    });
    expect(
      screen.getByText("Khai báo biến & Ép kiểu dữ liệu")
    ).toBeInTheDocument();
    expect(screen.queryByText("OOP Kế thừa")).not.toBeInTheDocument();

    // Open CRUD detail drawer
    fireEvent.click(screen.getByRole("button", { name: /CRUD Chi tiết/i }));

    const lockedTitle = await screen.findByLabelText("Tên bài học");
    expect(lockedTitle).toBeDisabled();
    expect(screen.getByLabelText("Pillar")).toBeDisabled();
    expect(screen.getByLabelText("Ngôn ngữ / Nhóm")).toBeDisabled();
    expect(screen.getByLabelText("Cấp độ")).toBeDisabled();
    expect(screen.getByLabelText("Chủ đề")).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Mục tiêu bài học"), {
      target: { value: "Hiểu cơ chế gán biến động" },
    });
    fireEvent.change(screen.getByLabelText("Gợi ý thực hành"), {
      target: { value: "Ép kiểu float sang int" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu chi tiết/i }));

    await waitFor(() => {
      expect(mockUpdateAdminSkillNode).toHaveBeenCalledWith("node-1", {
        summary: "Hiểu cơ chế gán biến động",
        practiceNote: "Ép kiểu float sang int",
        contentMd: null,
      });
    });
  });

  it("redirects /admin/programing_language to /admin/programming_language", async () => {
    const mod = await import(
      "@/app/(admin)/admin/programing_language/page"
    );
    mod.default();
    expect(mockRedirect).toHaveBeenCalledWith("/admin/programming_language");
  });
});
