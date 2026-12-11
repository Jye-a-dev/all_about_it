import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/config/rbac.config";
import AdminSyncLogsPage from "@/app/(admin)/admin/sync-logs/page";
import FrameworkPage from "@/app/(portal)/framework/page";
import ProgramingLanguagePage from "@/app/(portal)/programing_language/page";
import { AuthForm } from "@/components/auth/auth-form";
import {
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from "@/lib/api-client";

const replaceMock = vi.fn();
const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  usePathname: () => "/programing_language",
  useParams: () => ({ language: "python" }),
  useSearchParams: () => new URLSearchParams(),
}));

const mockAuth = {
  user: {
    id: "admin-1",
    githubId: "gh-admin",
    username: "admin",
    email: "admin@allaboutit.local",
    avatarUrl: null,
    role: "ADMIN" as Role,
    createdAt: "2026-01-01T00:00:00Z",
  },
  role: "ADMIN" as Role,
  isAuthenticated: true,
  isLoading: false,
  openAuthModal: vi.fn(),
  loginWithGitHub: vi.fn(),
  loginWithGoogle: vi.fn(),
  requestEmailOtp: vi.fn(),
  verifyEmailOtp: vi.fn(),
  loginWithDevUsername: vi.fn(),
  setSessionFromTokens: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
};

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuth,
}));

const deleteAdminSyncLogsMock = vi.fn();
const fetchAdminSyncLogsMock = vi.fn();

vi.mock("@/lib/admin-api", () => ({
  fetchAdminSyncLogs: (...args: unknown[]) => fetchAdminSyncLogsMock(...args),
  fetchAdminSyncLogById: vi.fn(),
  deleteAdminSyncLogs: (...args: unknown[]) => deleteAdminSyncLogsMock(...args),
  createAdminStack: vi.fn(),
  updateAdminStack: vi.fn(),
  archiveAdminStack: vi.fn(),
}));

const fetchSkillTreeMock = vi.fn();
const fetchAllTechStacksMock = vi.fn();

vi.mock("@/lib/skills-api", () => ({
  fetchSkillTree: (...args: unknown[]) => fetchSkillTreeMock(...args),
  fetchSkillNodeDetail: vi.fn(),
  fetchAllTechStacks: (...args: unknown[]) => fetchAllTechStacksMock(...args),
  createAdminSkillNode: vi.fn(),
  updateAdminSkillNode: vi.fn(),
  deleteAdminSkillNode: vi.fn(),
}));

describe("New Features: Remember Me, SyncLogs Bulk Delete, Language Pages, Framework Admin CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearStoredTokens();
    mockAuth.isAuthenticated = true;
    mockAuth.role = "ADMIN";
    mockAuth.user = {
      id: "admin-1",
      githubId: "gh-admin",
      username: "admin",
      email: "admin@allaboutit.local",
      avatarUrl: null,
      role: "ADMIN",
      createdAt: "2026-01-01T00:00:00Z",
    };
  });

  it("stores tokens in localStorage when rememberMe=true and sessionStorage when rememberMe=false", () => {
    setStoredTokens({ accessToken: "acc-1", refreshToken: "ref-1" }, true);
    expect(window.localStorage.getItem("allaboutit_access_token")).toBe("acc-1");
    expect(window.sessionStorage.getItem("allaboutit_access_token")).toBeNull();
    expect(getStoredTokens()).toEqual({
      accessToken: "acc-1",
      refreshToken: "ref-1",
    });

    setStoredTokens({ accessToken: "acc-2", refreshToken: "ref-2" }, false);
    expect(window.sessionStorage.getItem("allaboutit_access_token")).toBe("acc-2");
    expect(window.localStorage.getItem("allaboutit_access_token")).toBeNull();
    expect(getStoredTokens()).toEqual({
      accessToken: "acc-2",
      refreshToken: "ref-2",
    });
  });

  it("renders AuthForm in register mode with displayName and Remember Me", () => {
    mockAuth.isAuthenticated = false;
    mockAuth.role = "GUEST";
    mockAuth.user = null as never;

    render(<AuthForm mode="register" redirectPath="/user/presets" />);
    expect(screen.getByText("Đăng ký với GitHub")).toBeInTheDocument();
    expect(screen.getByText("Đăng ký với Google")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Tên hiển thị / Username (tùy chọn)")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Ghi nhớ tài khoản")).toBeChecked();
  });

  it("renders 30-day retention banner and executes bulk delete on /admin/sync-logs", async () => {
    fetchAdminSyncLogsMock.mockResolvedValue({
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          source: "GOOGLE_SHEETS",
          status: "SUCCESS",
          recordsProcessed: 12,
          durationMs: 120,
          createdAt: "2026-12-01T00:00:00Z",
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    deleteAdminSyncLogsMock.mockResolvedValue({ deletedCount: 1 });

    render(<AdminSyncLogsPage />);

    expect(
      await screen.findByText(
        "Hệ thống tự động xóa các bản ghi nhật ký cũ hơn 30 ngày."
      )
    ).toBeInTheDocument();

    const rowCheckbox = await screen.findByLabelText(
      "Chọn nhật ký 11111111-1111-4111-8111-111111111111"
    );
    fireEvent.click(rowCheckbox);

    expect(screen.getByText("Đã chọn 1 nhật ký")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Xóa mục đã chọn/i }));
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận xóa/i }));

    await waitFor(() => {
      expect(deleteAdminSyncLogsMock).toHaveBeenCalledWith([
        "11111111-1111-4111-8111-111111111111",
      ]);
    });
  });

  it("renders separate language links and Admin Add button on /programing_language", async () => {
    fetchSkillTreeMock.mockResolvedValue({
      summary: { totalNodes: 1, completedNodes: 0, progressPercent: 0 },
      tracks: [
        {
          track: "Programming_Language",
          totalNodes: 1,
          completedNodes: 0,
          progressPercent: 0,
          nodes: [
            {
              id: "node-1",
              slug: "python-starter-01",
              pillar: "Programming_Language",
              category: "Python",
              title: "Khai báo biến",
              byColor: null,
              sourcePath: null,
              parentId: null,
              sortOrder: 1,
              completed: false,
              updatedAt: null,
              level: "Starter",
              topic: "Biến",
              summary: "Hiểu biến",
              children: [],
            },
          ],
        },
      ],
    });

    render(<ProgramingLanguagePage />);
    expect(await screen.findByText("Python")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /\+ Thêm ngôn ngữ \/ bài học/i })
    ).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /Xem lộ trình & bài học/i });
    expect(links[0]).toHaveAttribute("href", "/programing_language/python");
  });

  it("hides + Thêm Framework on /framework and links Admin to /admin/stacks from drawer", async () => {
    fetchAllTechStacksMock.mockResolvedValue([
      {
        id: "stack-1",
        slug: "ai-fastapi",
        layer: "ai",
        name: "FastAPI",
        language: "Python",
        repoUrl: "https://github.com/tiangolo/fastapi",
        defaultPort: 3100,
        byColor: null,
        archType: "Microservice",
        scaleTags: ["ĐATN"],
        ratingScore: 9.5,
        architectureOverview: "Tổng quan FastAPI riêng",
        whenToUse: "Khi cần RAG API",
        whenToAvoid: "Khi không cần AI",
        status: "APPROVED",
        isActive: true,
      },
    ]);

    render(<FrameworkPage />);
    fireEvent.click(await screen.findByText("FastAPI"));
    expect(
      screen.queryByRole("button", { name: /\+ Thêm Framework/i })
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        "Tổng quan FastAPI riêng",
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    const adminLink = screen.getByRole("link", {
      name: /Biên tập chi tiết tại Admin/i,
    });
    expect(adminLink).toHaveAttribute("href", "/admin/stacks?stack=ai-fastapi");
  });
});
