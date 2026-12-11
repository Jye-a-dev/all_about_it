import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UserWorkspacePage from "@/app/(portal)/user/page";
import UserSettingsPage from "@/app/(portal)/user/settings/page";
import { USER_SETTINGS_COPY, USER_WORKSPACE_COPY } from "@/constants/copy";

const replaceMock = vi.fn();
const logoutMock = vi.fn();
const refreshSessionMock = vi.fn();
const loginWithGitHubMock = vi.fn();
const loginWithGoogleMock = vi.fn();
const mockFetchMyPresets = vi.fn();
const mockFetchSkillTree = vi.fn();
const mockApiFetch = vi.fn();

let mockAuthState = {
  user: {
    id: "user-1",
    githubId: "gh-1",
    googleId: null as string | null,
    username: "dev_member",
    email: "member@example.com",
    avatarUrl: null as string | null,
    role: "MEMBER" as const,
    createdAt: "2026-01-01T00:00:00Z",
  },
  role: "MEMBER" as "GUEST" | "MEMBER" | "CONTRIBUTOR" | "ADMIN",
  isAuthenticated: true,
  isLoading: false,
  loginWithGitHub: loginWithGitHubMock,
  loginWithGoogle: loginWithGoogleMock,
  logout: logoutMock,
  refreshSession: refreshSessionMock,
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
  usePathname: () => "/user",
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/lib/presets-api", () => ({
  fetchMyPresets: () => mockFetchMyPresets(),
}));

vi.mock("@/lib/skills-api", () => ({
  fetchSkillTree: () => mockFetchSkillTree(),
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  };
});

describe("SCR-05 (/user) & SCR-07 (/user/settings)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      ...mockAuthState,
      role: "MEMBER",
      isAuthenticated: true,
      isLoading: false,
    };
  });

  it("SCR-05: redirects GUEST to /401", async () => {
    mockAuthState = {
      ...mockAuthState,
      role: "GUEST",
      isAuthenticated: false,
    };
    mockFetchMyPresets.mockResolvedValue([]);
    mockFetchSkillTree.mockResolvedValue({
      summary: { totalNodes: 0, completedNodes: 0, progressPercent: 0 },
      tracks: [],
    });

    render(<UserWorkspacePage />);

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/401?redirect=%2Fuser");
    });
  });

  it("SCR-05: displays KPI cards, recent presets, and learning progress for MEMBER", async () => {
    mockFetchMyPresets.mockResolvedValue([
      {
        id: "preset-1",
        ownerId: "user-1",
        title: "MVP Stack",
        scale: "Start Up",
        selectedLayersJson: { client: "client-nextjs" },
        updatedAt: "2026-01-02T00:00:00Z",
      },
    ]);
    mockFetchSkillTree.mockResolvedValue({
      summary: { totalNodes: 10, completedNodes: 4, progressPercent: 40 },
      tracks: [
        {
          track: "Knowledge",
          totalNodes: 10,
          completedNodes: 4,
          progressPercent: 40,
          nodes: [],
        },
      ],
    });

    render(<UserWorkspacePage />);

    expect(await screen.findByText("MVP Stack")).toBeInTheDocument();
    expect(
      screen.getByText(USER_WORKSPACE_COPY.overview.kpis.presetsTitle)
    ).toBeInTheDocument();
    expect(screen.getByText("Knowledge")).toBeInTheDocument();
  });

  it("SCR-07: updates profile username, shows OAuth connection status, and logs out", async () => {
    mockApiFetch.mockResolvedValueOnce({ success: true, data: {} });
    refreshSessionMock.mockResolvedValueOnce(mockAuthState.user);
    logoutMock.mockResolvedValueOnce(undefined);

    render(<UserSettingsPage />);

    const usernameInput = screen.getByLabelText(
      USER_SETTINGS_COPY.profile.usernameLabel
    );
    fireEvent.change(usernameInput, { target: { value: "updated_member" } });
    fireEvent.click(
      screen.getByRole("button", { name: USER_SETTINGS_COPY.profile.saveButton })
    );

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({ username: "updated_member" }),
      });
    });

    expect(
      screen.getAllByText(USER_SETTINGS_COPY.connections.connectedBadge).length
    ).toBeGreaterThanOrEqual(2);

    fireEvent.click(
      screen.getByRole("button", { name: USER_SETTINGS_COPY.session.logoutButton })
    );
    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
    });
  });
});
