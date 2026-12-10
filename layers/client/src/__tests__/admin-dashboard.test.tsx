import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboardPage from "@/app/(admin)/admin/page";
import { ADMIN_COPY } from "@/constants/copy";
import { ApiError } from "@/lib/api-client";
import type { AdminDashboardStats } from "@/types/admin";

const mockFetchAdminStats = vi.fn();
const mockTriggerAdminSync = vi.fn();

vi.mock("@/lib/admin-api", () => ({
  fetchAdminStats: () => mockFetchAdminStats(),
  triggerAdminSync: (payload: unknown) => mockTriggerAdminSync(payload),
}));

const SAMPLE_STATS: AdminDashboardStats = {
  totalUsers: 12,
  usersByRole: { GUEST: 2, MEMBER: 8, CONTRIBUTOR: 1, ADMIN: 1 },
  activeTechStacks: 24,
  totalSkillNodes: 40,
  totalPresets: 15,
  totalKnowledgeChunks: 120,
  activeRegistryVersionHash: "hash-abc-123",
  lastSync: {
    id: "sync-1",
    source: "GOOGLE_SHEETS",
    status: "SUCCESS",
    recordsProcessed: 24,
    durationMs: 320,
    createdAt: "2026-12-10T00:00:00.000Z",
  },
};

describe("SCR-07 Admin Dashboard & 1-Way CMS Sync (/admin)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders dashboard stats and triggers dry run sync", async () => {
    mockFetchAdminStats.mockResolvedValue(SAMPLE_STATS);
    mockTriggerAdminSync.mockResolvedValue({
      versionHash: "dry-hash-999",
      snapshotId: null,
      recordsProcessed: 30,
      durationMs: 180,
      dryRun: true,
    });

    render(<AdminDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
      expect(screen.getByText("120")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.dashboard.sync.dryRunButton })
    );

    await waitFor(() => {
      expect(mockTriggerAdminSync).toHaveBeenCalledWith({
        source: "all",
        dryRun: true,
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText(ADMIN_COPY.dashboard.sync.dryRunSuccessTitle)
      ).toBeInTheDocument();
    });
  });

  it("renders 422 validation error table with sheetTab, rowNumber, and field", async () => {
    mockFetchAdminStats.mockResolvedValue(SAMPLE_STATS);
    mockTriggerAdminSync.mockRejectedValue(
      new ApiError("CMS validation failed", 422, {
        error: "CMS_VALIDATION_FAILED",
        errors: [
          {
            sheetTab: "TechStack",
            rowNumber: 14,
            field: "defaultPort",
            message: "Port 5432 is reserved for PostgreSQL",
          },
        ],
      })
    );

    render(<AdminDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.dashboard.sync.syncNowButton })
    );

    await waitFor(() => {
      expect(
        screen.getByText(ADMIN_COPY.dashboard.sync.error422Title)
      ).toBeInTheDocument();
    });

    expect(screen.getByText("TechStack")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("defaultPort")).toBeInTheDocument();
    expect(
      screen.getByText("Port 5432 is reserved for PostgreSQL")
    ).toBeInTheDocument();
  });
});
