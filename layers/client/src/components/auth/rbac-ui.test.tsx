import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/config/rbac.config";
import { AuthModal, Can, RoleGuard } from "@/components/auth";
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

      expect(screen.queryByText("My Presets")).not.toBeInTheDocument();
      expect(screen.queryByText("Admin")).not.toBeInTheDocument();
      expect(screen.getByText("Kiến trúc 7 tầng")).toBeInTheDocument();
      expect(screen.getByText("denied-presets")).toBeInTheDocument();
      expect(screen.queryByText("allowed-presets")).not.toBeInTheDocument();
    });

    it("shows /presets and hides /admin for MEMBER and CONTRIBUTOR", () => {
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

        expect(screen.getByText("My Presets")).toBeInTheDocument();
        expect(screen.queryByText("Admin")).not.toBeInTheDocument();
        expect(screen.queryByText("ADMIN")).not.toBeInTheDocument();
        expect(screen.queryByText("admin-secret")).not.toBeInTheDocument();
        unmount();
      }
    });

    it("hides /admin and ADMIN badge in MobileNav and Footer for GUEST, MEMBER, CONTRIBUTOR", () => {
      for (const role of ["GUEST", "MEMBER", "CONTRIBUTOR"] as const) {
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
        expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();
        unmount();
      }
    });

    it("shows all navigation items including /admin for ADMIN", () => {
      setRoleState("ADMIN");
      render(
        <>
          <Navbar />
          <Can permission="admin:access">
            <span>admin-secret</span>
          </Can>
        </>
      );

      expect(screen.getByText("My Presets")).toBeInTheDocument();
      expect(screen.getAllByText("Admin").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("admin-secret")).toBeInTheDocument();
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

    it("redirects GUEST accessing /presets to /401?redirect=%2Fpresets", async () => {
      mockPathname = "/presets";
      setRoleState("GUEST");
      render(
        <RoleGuard minRole="MEMBER" mode="redirect">
          <div>Presets Content</div>
        </RoleGuard>
      );

      expect(screen.queryByText("Presets Content")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith("/401?redirect=%2Fpresets");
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

      expect(screen.getByText("Tổng quan & CMS Sync").closest("a")).toHaveAttribute(
        "href",
        "/admin"
      );
      expect(screen.getByText("TechStacks & Templates").closest("a")).toHaveAttribute(
        "href",
        "/admin/stacks"
      );
      expect(screen.getByText("Lịch sử Sync & Rollback").closest("a")).toHaveAttribute(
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

  describe("AuthModal 6-character Email OTP flow", () => {
    it("requests 6-char code and verifies pasted 6-char OTP", async () => {
      setRoleState("GUEST", false, true);
      render(<AuthModal />);

      expect(screen.getByText("Tiếp tục với GitHub")).toBeInTheDocument();
      expect(screen.getByText("Tiếp tục với Google")).toBeInTheDocument();

      const emailInput = screen.getByLabelText("Địa chỉ Email");
      fireEvent.change(emailInput, { target: { value: "member@example.com" } });
      fireEvent.click(screen.getByRole("button", { name: /Gửi mã xác nhận/i }));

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
        name: /Xác nhận & Đăng nhập/i,
      });
      fireEvent.click(verifyBtn);

      await waitFor(() => {
        expect(mockAuthState.verifyEmailOtp).toHaveBeenCalledWith(
          "member@example.com",
          "K7M9P2"
        );
      });
    });
  });
});
