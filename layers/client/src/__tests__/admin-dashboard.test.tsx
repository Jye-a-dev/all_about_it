import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboardPage from "@/app/(admin)/admin/page";
import { ADMIN_COPY } from "@/constants/copy";
import { ApiError } from "@/lib/api-client";
import type { AdminDashboardStats } from "@/types/admin";

const mockFetchAdminStats = vi.fn();
const mockFetchAdminSyncLogById = vi.fn();
const mockFetchAdminSyncSources = vi.fn();
const mockTriggerAdminSync = vi.fn();
const mockTriggerAdminTelemetrySync = vi.fn();

vi.mock("@/lib/admin-api", () => ({
  fetchAdminStats: () => mockFetchAdminStats(),
  fetchAdminSyncLogById: (id: string) => mockFetchAdminSyncLogById(id),
  fetchAdminSyncSources: () => mockFetchAdminSyncSources(),
  triggerAdminSync: (payload: unknown) => mockTriggerAdminSync(payload),
  triggerAdminTelemetrySync: () => mockTriggerAdminTelemetrySync(),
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
    mockFetchAdminSyncSources.mockResolvedValue({
      spreadsheet: {
        id: "sheet-1",
        title: "Framework",
        tabs: [
          { name: "Client", index: 0 },
          { name: "Server", index: 1 },
        ],
      },
      drive: {
        folders: [
          {
            key: "knowledge",
            id: "folder-k",
            name: "Knowledge",
            files: [
              { id: "file-k1", name: "Clean.md", mimeType: "text/markdown" },
            ],
          },
          {
            key: "programming_language",
            id: "folder-pl",
            name: "Programming_Language",
            files: [
              { id: "file-pl1", name: "Rust.md", mimeType: "text/markdown" },
            ],
          },
        ],
      },
    });
  });

  it("opens Diff Preview modal on Sync Now (dryRun first) and only commits dryRun: false on Confirm", async () => {
    mockFetchAdminStats.mockResolvedValue(SAMPLE_STATS);
    mockTriggerAdminSync
      .mockResolvedValueOnce({
        versionHash: "dry-hash-999",
        snapshotId: null,
        recordsProcessed: 30,
        durationMs: 180,
        dryRun: true,
        diff: {
          summary: {
            addedCount: 1,
            changedCount: 1,
            removedCount: 1,
            unchangedCount: 5,
          },
          added: [
            {
              entityType: "TechStack",
              slug: "server-nestjs",
              name: "NestJS",
              layer: "Server",
            },
          ],
          changed: [
            {
              entityType: "TechStack",
              slug: "web-nextjs",
              name: "Next.js",
              layer: "Web",
              changes: [{ field: "archType", oldValue: "CSR", newValue: "SSR" }],
            },
          ],
          removed: [
            {
              entityType: "TechStack",
              slug: "legacy-express",
              name: "Express",
              layer: "Server",
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        versionHash: "live-hash-1000",
        snapshotId: "snap-1000",
        recordsProcessed: 30,
        durationMs: 250,
        dryRun: false,
      });

    render(<AdminDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
      expect(screen.getByText("120")).toBeInTheDocument();
    });

    // Dropdown <select> must be completely removed
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.dashboard.sync.syncNowButton })
    );

    await waitFor(() => {
      expect(mockTriggerAdminSync).toHaveBeenCalledTimes(1);
      expect(mockTriggerAdminSync).toHaveBeenCalledWith(
        expect.objectContaining({
          dryRun: true,
          sheetTabs: expect.any(Array),
          driveFolderKeys: ["knowledge", "programming_language"],
          driveFileIds: [],
        })
      );
    });

    // Modal opens with Adding tab active by default
    await waitFor(() => {
      expect(
        screen.getByText(ADMIN_COPY.dashboard.sync.diffModal.title)
      ).toBeInTheDocument();
    });
    expect(screen.getByText("NestJS")).toBeInTheDocument();

    // Switch to Changing tab
    fireEvent.click(
      screen.getByRole("button", {
        name: /Changing/,
      })
    );
    expect(screen.getByText("Next.js")).toBeInTheDocument();

    // Switch to Removing tab
    fireEvent.click(
      screen.getByRole("button", {
        name: /Removing/,
      })
    );
    expect(screen.getByText("Express")).toBeInTheDocument();

    // Confirm Sync triggers dryRun: false
    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.confirmButton,
      })
    );

    await waitFor(() => {
      expect(mockTriggerAdminSync).toHaveBeenCalledTimes(2);
      expect(mockTriggerAdminSync).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          dryRun: false,
          sheetTabs: expect.any(Array),
          driveFolderKeys: ["knowledge", "programming_language"],
          driveFileIds: [],
        })
      );
    });
  }, 15000);

  it("renders 422 validation error table in modal and disables Confirm button", async () => {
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
        screen.getByText(ADMIN_COPY.dashboard.sync.diffModal.errorTitle)
      ).toBeInTheDocument();
    });

    expect(screen.getAllByText("TechStack").length).toBeGreaterThan(0);
    expect(screen.getAllByText("14").length).toBeGreaterThan(0);
    expect(screen.getAllByText("defaultPort").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.confirmButton,
      })
    ).toBeDisabled();
  });

  it("polls SyncLog until SUCCESS when Confirm Sync returns 202 syncLogId", async () => {
    mockFetchAdminStats.mockResolvedValue(SAMPLE_STATS);
    mockTriggerAdminSync
      .mockResolvedValueOnce({
        versionHash: "dry-hash-202",
        snapshotId: null,
        recordsProcessed: 10,
        durationMs: 90,
        dryRun: true,
        diff: {
          summary: {
            addedCount: 1,
            changedCount: 0,
            removedCount: 0,
            unchangedCount: 9,
          },
          added: [
            {
              entityType: "TechStack",
              slug: "db-postgres",
              name: "PostgreSQL",
              layer: "Data",
            },
          ],
          changed: [],
          removed: [],
        },
      })
      .mockResolvedValueOnce({
        syncLogId: "log-202-uuid",
        status: "RUNNING",
        dryRun: false,
      });

    mockFetchAdminSyncLogById
      .mockResolvedValueOnce({
        id: "log-202-uuid",
        source: "GOOGLE_SHEETS",
        status: "RUNNING",
        recordsProcessed: 0,
        durationMs: null,
        createdAt: "2026-12-11T00:00:00.000Z",
      })
      .mockResolvedValueOnce({
        id: "log-202-uuid",
        source: "GOOGLE_SHEETS",
        status: "SUCCESS",
        recordsProcessed: 10,
        durationMs: 1200,
        versionHash: "live-hash-202",
        snapshot: {
          id: "snap-202",
          versionHash: "live-hash-202",
          isActive: true,
        },
        createdAt: "2026-12-11T00:00:00.000Z",
      });

    render(<AdminDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.dashboard.sync.syncNowButton })
    );

    await waitFor(() => {
      expect(
        screen.getByText(ADMIN_COPY.dashboard.sync.diffModal.title)
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.confirmButton,
      })
    );

    await waitFor(
      () => {
        expect(mockFetchAdminSyncLogById).toHaveBeenCalledWith("log-202-uuid");
        expect(mockFetchAdminSyncLogById).toHaveBeenCalledTimes(2);
      },
      { timeout: 5000 }
    );
  }, 15000);

  it("allows selecting specific Sheet tabs & Drive files in Sync Popup and sends them on Preview & Confirm", async () => {
    mockFetchAdminStats.mockResolvedValue(SAMPLE_STATS);
    mockTriggerAdminSync
      .mockResolvedValueOnce({
        versionHash: "dry-partial-1",
        snapshotId: null,
        recordsProcessed: 2,
        durationMs: 45,
        dryRun: true,
        diff: {
          summary: {
            addedCount: 1,
            changedCount: 0,
            removedCount: 0,
            unchangedCount: 1,
          },
          added: [
            {
              entityType: "TechStack",
              slug: "client-react",
              name: "React",
              layer: "client",
            },
          ],
          changed: [],
          removed: [],
        },
      })
      .mockResolvedValueOnce({
        versionHash: "live-partial-1",
        snapshotId: "snap-partial-1",
        recordsProcessed: 2,
        durationMs: 90,
        dryRun: false,
      });

    render(<AdminDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("12")).toBeInTheDocument();
    });

    // Open Sync Popup directly via scope configuration button
    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.configureScopeButton,
      })
    );

    await waitFor(() => {
      expect(mockFetchAdminSyncSources).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Clean.md")).toBeInTheDocument();
    });

    // Clear all -> Preview & Confirm buttons must be disabled and warning shown
    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.clearAllButton,
      })
    );
    expect(
      screen.getByText(ADMIN_COPY.dashboard.sync.diffModal.emptySelectionWarning)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.previewDiffButton,
      })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.confirmButton,
      })
    ).toBeDisabled();

    // Select 'Client' tab and specific Drive file 'Clean.md'
    fireEvent.click(screen.getByLabelText("Client"));
    fireEvent.click(screen.getByLabelText("Clean.md"));

    // Preview Diff sends selected sheetTabs & driveFileIds
    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.previewDiffButton,
      })
    );

    await waitFor(() => {
      expect(mockTriggerAdminSync).toHaveBeenCalledWith({
        dryRun: true,
        sheetTabs: ["Client"],
        driveFolderKeys: ["knowledge"],
        driveFileIds: [],
      });
      expect(screen.getByText("React")).toBeInTheDocument();
    });

    // Confirm Sync sends the exact same selection with dryRun: false
    fireEvent.click(
      screen.getByRole("button", {
        name: ADMIN_COPY.dashboard.sync.diffModal.confirmButton,
      })
    );

    await waitFor(() => {
      expect(mockTriggerAdminSync).toHaveBeenNthCalledWith(2, {
        dryRun: false,
        sheetTabs: ["Client"],
        driveFolderKeys: ["knowledge"],
        driveFileIds: [],
      });
    });
  }, 15000);
});
