import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/config/rbac.config";
import ForbiddenPage from "@/app/403/page";
import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import { AuthForm, Can, RoleGuard } from "@/components/auth";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { Footer } from "@/components/layout/footer";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Navbar } from "@/components/layout/navbar";

const replaceMock = vi.fn();
let mockPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

interface MockAuthState {
  user: {
    id: string;
    githubId: string | null;
    googleId?: string | null;
    username: string;
    email: string | null;
    avatarUrl: string | null;
    role: Role;
    createdAt: string;
  } | null;
  role: Role;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  authModalRedirect?: string;
  openAuthModal: (redirectPath?: string) => void;
  closeAuthModal: () => void;
  loginWithGitHub: (redirectPath?: string) => void;
  loginWithGoogle: (redirectPath?: string) => void;
  requestEmailOtp: (email: string) => Promise<{
    sent: boolean;
    expiresInSeconds: number;
    cooldownSeconds: number;
  }>;
  verifyEmailOtp: (email: string, code: string) => Promise<unknown>;
  loginWithDevUsername: () => Promise<never>;
  setSessionFromTokens: () => Promise<null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<null>;
}

let mockAuthState: MockAuthState;

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuthState,
}));

function setRoleState(role: Role, isLoading = false, isAuthModalOpen = false) {
  mockAuthState = {
    user:
      role === "GUEST"
        ? null
        : {
            id: "u-1",
            githubId: "gh-1",
            googleId: null,
            username: `${role.toLowerCase()}_user`,
            email: null,
            avatarUrl: null,
            role,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
    role,
    isAuthenticated: role !== "GUEST",
    isLoading,
    isAuthModalOpen,
    authModalRedirect: undefined,
    openAuthModal: vi.fn(),
    closeAuthModal: vi.fn(),
    loginWithGitHub: vi.fn(),
    loginWithGoogle: vi.fn(),
    requestEmailOtp: vi.fn().mockResolvedValue({
      sent: true,
      expiresInSeconds: 600,
      cooldownSeconds: 60,
    }),
    verifyEmailOtp: vi.fn().mockResolvedValue({
      id: "u-2",
      githubId: null,
      username: "email_member",
      email: "member@example.com",
      avatarUrl: null,
      role: "MEMBER",
      createdAt: "2026-01-01T00:00:00.000Z",
    }),
    loginWithDevUsername: vi.fn(),
    setSessionFromTokens: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  };
}

describe("RBAC UI & Layout Components", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    mockPathname = "/";
  });

  describe("Navbar & <Can>", () => {
    it("hides /presets and /admin for GUEST", () => {
      setRoleState("GUEST");
      render(
        <>
          <Navbar />
          <Can permission="presets:manage" fallback={<span>denied-presets</span>}>
            <span>allowed-presets</span>
          </Can>
        </>
      );

      expect(screen.queryByText("Không gian của tôi")).not.toBeInTheDocument();
      expect(screen.queryByText("Admin")).not.toBeInTheDocument();
      expect(screen.queryByText("Kiến trúc 7 tầng")).not.toBeInTheDocument();
      expect(screen.getByText("Tổng quan")).toBeInTheDocument();
      expect(screen.getByText("denied-presets")).toBeInTheDocument();
      expect(screen.queryByText("allowed-presets")).not.toBeInTheDocument();
    });

    it("shows /user and hides /admin for MEMBER and CONTRIBUTOR", () => {
      for (const role of ["MEMBER", "CONTRIBUTOR"] as const) {
        setRoleState(role);
        const { unmount } = render(
          <>
            <Navbar />
            <Can permission="admin:access">
              <span>admin-secret</span>
            </Can>
          </>
        );

        expect(screen.getByText("Không gian của tôi")).toBeInTheDocument();
        expect(screen.queryByText("Admin")).not.toBeInTheDocument();
        expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
        expect(screen.queryByText("admin-secret")).not.toBeInTheDocument();
        unmount();
      }
    });

    it("hides /admin and ADMIN badge in public Navbar, MobileNav, and Footer for all roles", () => {
      for (const role of ["GUEST", "MEMBER", "CONTRIBUTOR", "ADMIN"] as const) {
        setRoleState(role);
        const { unmount } = render(
          <>
            <Navbar />
            <Footer />
          </>
        );

        fireEvent.click(
          screen.getByRole("button", { name: "Mở menu điều hướng" })
        );
        expect(screen.queryByText("Admin")).not.toBeInTheDocument();
        expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /^admin$/i })).not.toBeInTheDocument();
        expect(screen.queryByText(/:3000|:5000|:80\/443/)).not.toBeInTheDocument();
        unmount();
      }
    });

    it("places /admin inside ADMIN account dropdown only", () => {
      setRoleState("ADMIN");
      render(
        <>
          <Navbar />
          <Can permission="admin:access">
            <span>admin-secret</span>
          </Can>
        </>
      );

      expect(screen.getByText("Không gian của tôi")).toBeInTheDocument();
      expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
      expect(screen.getByText("admin-secret")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /admin_user/i }));
      expect(screen.getByRole("menuitem", { name: "Quản trị hệ thống" })).toHaveAttribute(
        "href",
        "/admin"
      );
    });
  });

  describe("<RoleGuard mode='redirect'>", () => {
    it("redirects MEMBER accessing /admin to /403", async () => {
      mockPathname = "/admin";
      setRoleState("MEMBER");
      render(
        <RoleGuard minRole="ADMIN" mode="redirect" fallbackTo="/403">
          <div>Admin Content</div>
        </RoleGuard>
      );

      expect(screen.queryByText("Admin Content")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith("/403");
      });
    });

    it("redirects GUEST accessing /user/presets to /401?redirect=%2Fuser%2Fpresets", async () => {
      mockPathname = "/user/presets";
      setRoleState("GUEST");
      render(
        <RoleGuard minRole="MEMBER" mode="redirect">
          <div>Presets Content</div>
        </RoleGuard>
      );

      expect(screen.queryByText("Presets Content")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith(
          "/401?redirect=%2Fuser%2Fpresets"
        );
      });
    });

    it("allows ADMIN into /admin without redirecting", () => {
      mockPathname = "/admin";
      setRoleState("ADMIN");
      render(
        <RoleGuard minRole="ADMIN" mode="redirect" fallbackTo="/403">
          <div>Admin Content</div>
        </RoleGuard>
      );

      expect(screen.getByText("Admin Content")).toBeInTheDocument();
      expect(replaceMock).not.toHaveBeenCalled();
    });
  });

  describe("AdminSidebar & MinimalShell", () => {
    it("renders all 4 /admin* links in AdminSidebar", () => {
      setRoleState("ADMIN");
      render(<AdminSidebar user={mockAuthState.user} />);

      expect(screen.getByText("Tổng quan & Sync CMS").closest("a")).toHaveAttribute(
        "href",
        "/admin"
      );
      expect(screen.getByText("Quản trị TechStack").closest("a")).toHaveAttribute(
        "href",
        "/admin/stacks"
      );
      expect(screen.getByText("Lịch sử Sync & Lỗi 422").closest("a")).toHaveAttribute(
        "href",
        "/admin/sync-logs"
      );
      expect(screen.getByText("Người dùng & Phân quyền").closest("a")).toHaveAttribute(
        "href",
        "/admin/users"
      );
    });

    it("renders MinimalShell with HTTP status code for 401 and 429", () => {
      const { unmount } = render(
        <MinimalShell statusCode="401" title="Yêu cầu đăng nhập">
          <div>Auth Panel</div>
        </MinimalShell>
      );
      expect(screen.getByText("HTTP 401")).toBeInTheDocument();
      expect(screen.getByText("Yêu cầu đăng nhập")).toBeInTheDocument();
      unmount();

      render(
        <MinimalShell statusCode="429" title="Chạm giới hạn tần suất">
          <div>Cooldown Panel</div>
        </MinimalShell>
      );
      expect(screen.getByText("HTTP 429")).toBeInTheDocument();
      expect(screen.getByText("Chạm giới hạn tần suất")).toBeInTheDocument();
    });
  });

  describe("AuthForm 6-character Email OTP flow", () => {
    it("requests 6-char code and verifies pasted 6-char OTP with rememberMe", async () => {
      setRoleState("GUEST", false, false);
      render(<AuthForm mode="login" />);

      expect(screen.getByText("Tiếp tục với GitHub")).toBeInTheDocument();
      expect(screen.getByText("Tiếp tục với Google")).toBeInTheDocument();
      expect(screen.getByLabelText("Ghi nhớ tài khoản")).toBeChecked();

      const emailInput = screen.getByLabelText("Địa chỉ Email");
      fireEvent.change(emailInput, { target: { value: "member@example.com" } });
      fireEvent.click(screen.getByRole("button", { name: /Gửi mã xác thực/i }));

      await waitFor(() => {
        expect(mockAuthState.requestEmailOtp).toHaveBeenCalledWith(
          "member@example.com"
        );
      });

      const firstOtpBox = await screen.findByLabelText("Ký tự thứ 1");
      fireEvent.paste(firstOtpBox, {
        clipboardData: { getData: () => "k7m9p2" },
      });

      const verifyBtn = screen.getByRole("button", {
        name: /Xác nhận đăng nhập/i,
      });
      fireEvent.click(verifyBtn);

      await waitFor(() => {
        expect(mockAuthState.verifyEmailOtp).toHaveBeenCalledWith(
          "member@example.com",
          "K7M9P2",
          { rememberMe: true, displayName: undefined }
        );
      });
    });
  });

  describe("System Error & Status Screens (SCR-16, SCR-17, SCR-19)", () => {
    it("renders SCR-16 (/403) with role, home CTA, and /user link when authenticated", () => {
      setRoleState("MEMBER");
      render(<ForbiddenPage />);
      expect(screen.getByText("HTTP 403")).toBeInTheDocument();
      expect(screen.getByText("MEMBER")).toBeInTheDocument();
      expect(screen.getByText("Quay về Trang chủ").closest("a")).toHaveAttribute("href", "/");
      expect(screen.getByText("Không gian của tôi").closest("a")).toHaveAttribute(
        "href",
        "/user"
      );
    });

    it("renders SCR-17 (/404) in MinimalShell with 4 navigation shortcuts", () => {
      render(<NotFound />);
      expect(screen.getByText("HTTP 404")).toBeInTheDocument();
      expect(screen.getByText("Trang chủ").closest("a")).toHaveAttribute("href", "/");
      expect(screen.getByText("Ngôn ngữ lập trình").closest("a")).toHaveAttribute(
        "href",
        "/programing_language"
      );
      expect(screen.getByText("Framework").closest("a")).toHaveAttribute(
        "href",
        "/framework"
      );
      expect(screen.getByText("Gợi ý công nghệ").closest("a")).toHaveAttribute(
        "href",
        "/calculator"
      );
    });

    it("renders SCR-16 (/500) without stack trace and with Retry + Home actions", () => {
      const resetMock = vi.fn();
      const err = new Error("Internal database connection error at line 42");
      render(<ErrorPage error={err} reset={resetMock} />);
      expect(screen.getByText("HTTP 500")).toBeInTheDocument();
      expect(
        screen.queryByText(/Internal database connection error/i)
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
      expect(resetMock).toHaveBeenCalledTimes(1);
      expect(
        screen.getAllByText("Về Trang chủ").some((el) => el.closest("a")?.getAttribute("href") === "/")
      ).toBe(true);
    });
  });
});
