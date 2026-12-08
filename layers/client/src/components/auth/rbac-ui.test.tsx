import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/config/rbac.config";
import { Can, RoleGuard } from "@/components/auth";
import { Navbar } from "@/components/layout/navbar";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
}));

interface MockAuthState {
  user: {
    id: string;
    githubId: string;
    username: string;
    email: string | null;
    avatarUrl: string | null;
    role: Role;
    createdAt: string;
  } | null;
  role: Role;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginWithGitHub: () => void;
  loginWithDevUsername: () => Promise<never>;
  setSessionFromTokens: () => Promise<null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<null>;
}

let mockAuthState: MockAuthState;

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuthState,
}));

function setRoleState(role: Role, isLoading = false) {
  mockAuthState = {
    user:
      role === "GUEST"
        ? null
        : {
            id: "u-1",
            githubId: "gh-1",
            username: `${role.toLowerCase()}_user`,
            email: null,
            avatarUrl: null,
            role,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
    role,
    isAuthenticated: role !== "GUEST",
    isLoading,
    loginWithGitHub: vi.fn(),
    loginWithDevUsername: vi.fn(),
    setSessionFromTokens: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  };
}

describe("RBAC UI Components", () => {
  beforeEach(() => {
    replaceMock.mockReset();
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
        expect(screen.queryByText("admin-secret")).not.toBeInTheDocument();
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

    it("redirects GUEST accessing /presets to /", async () => {
      setRoleState("GUEST");
      render(
        <RoleGuard minRole="MEMBER" mode="redirect">
          <div>Presets Content</div>
        </RoleGuard>
      );

      expect(screen.queryByText("Presets Content")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith("/");
      });
    });

    it("allows ADMIN into /admin without redirecting", () => {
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
});
