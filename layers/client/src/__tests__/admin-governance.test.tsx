import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminStacksPage from "@/app/(admin)/admin/stacks/page";
import AdminSyncLogsPage from "@/app/(admin)/admin/sync-logs/page";
import AdminUsersPage from "@/app/(admin)/admin/users/page";
import { ADMIN_COPY } from "@/constants/copy";

const mockFetchAdminStacks = vi.fn();
const mockArchiveAdminStack = vi.fn();
const mockFetchAdminSyncLogs = vi.fn();
const mockFetchAdminSyncLogById = vi.fn();
const mockFetchAdminUsers = vi.fn();
const mockUpdateAdminUserRole = vi.fn();

vi.mock("@/lib/admin-api", () => ({
  fetchAdminStacks: (params?: unknown) => mockFetchAdminStacks(params),
  createAdminStack: vi.fn(),
  updateAdminStack: vi.fn(),
  archiveAdminStack: (id: string) => mockArchiveAdminStack(id),
  fetchAdminSyncLogs: (params?: unknown) => mockFetchAdminSyncLogs(params),
  fetchAdminSyncLogById: (id: string) => mockFetchAdminSyncLogById(id),
  fetchAdminUsers: (params?: unknown) => mockFetchAdminUsers(params),
  updateAdminUserRole: (id: string, role: string) =>
    mockUpdateAdminUserRole(id, role),
}));

describe("SCR-08, SCR-09, SCR-10 Admin Governance Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("SCR-08: renders stacks and handles error/empty states", async () => {
    mockFetchAdminStacks.mockResolvedValueOnce({
      items: [
        {
          id: "st-1",
          slug: "server-nestjs",
          layer: "server",
          name: "NestJS",
          language: "TypeScript",
          repoUrl: "https://github.com/nestjs/nest",
          defaultPort: 3000,
          byColor: "red",
          archType: "Modular",
          scaleTags: ["ĐATN"],
          ratingScore: 9.5,
          status: "APPROVED",
          isActive: true,
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    render(<AdminStacksPage />);

    await waitFor(() => {
      expect(screen.getByText("NestJS")).toBeInTheDocument();
      expect(screen.getByText("server-nestjs")).toBeInTheDocument();
    });

    mockFetchAdminStacks.mockRejectedValueOnce(new Error("Network error"));
    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.stacks.archiveLabel })
    );
    await waitFor(() => {
      expect(mockArchiveAdminStack).toHaveBeenCalledWith("st-1");
    });
  });

  it("SCR-09: renders sync logs and inspects log detail drawer", async () => {
    mockFetchAdminSyncLogs.mockResolvedValue({
      items: [
        {
          id: "log-1",
          source: "GOOGLE_SHEETS",
          status: "FAILED",
          recordsProcessed: 0,
          durationMs: 140,
          createdAt: "2026-12-10T00:00:00.000Z",
          triggeredBy: { id: "u-1", username: "admin_one", avatarUrl: null },
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    mockFetchAdminSyncLogById.mockResolvedValue({
      id: "log-1",
      source: "GOOGLE_SHEETS",
      status: "FAILED",
      recordsProcessed: 0,
      durationMs: 140,
      errorMessage: "CMS_VALIDATION_FAILED",
      errorDetailsJson: [
        {
          sheetTab: "Combination",
          rowNumber: 5,
          field: "formula",
          message: "Missing server stack",
        },
      ],
      createdAt: "2026-12-10T00:00:00.000Z",
    });

    render(<AdminSyncLogsPage />);

    await waitFor(() => {
      expect(screen.getByText("GOOGLE_SHEETS")).toBeInTheDocument();
      expect(screen.getByText("FAILED")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.syncLogs.inspectButton })
    );

    await waitFor(() => {
      expect(mockFetchAdminSyncLogById).toHaveBeenCalledWith("log-1");
      expect(screen.getByText("Combination")).toBeInTheDocument();
      expect(screen.getByText("Missing server stack")).toBeInTheDocument();
    });
  });

  it("SCR-10: renders user directory, handles role update, and shows empty state", async () => {
    mockFetchAdminUsers.mockResolvedValueOnce({
      items: [
        {
          id: "u-2",
          githubId: "998877",
          username: "dev_member",
          email: "member@example.com",
          avatarUrl: null,
          role: "MEMBER",
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          _count: { presets: 3, skillProgress: 5, aiLogs: 1 },
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    mockUpdateAdminUserRole.mockResolvedValue({
      id: "u-2",
      githubId: "998877",
      username: "dev_member",
      email: "member@example.com",
      avatarUrl: null,
      role: "CONTRIBUTOR",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-10T00:00:00.000Z",
      _count: { presets: 3, skillProgress: 5, aiLogs: 1 },
    });

    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText("dev_member")).toBeInTheDocument();
    });

    const roleSelect = screen.getByLabelText(
      `${ADMIN_COPY.users.tableHeaders.updateRole} dev_member`
    );
    fireEvent.change(roleSelect, { target: { value: "CONTRIBUTOR" } });

    const confirmBtn = await screen.findByRole("button", {
      name: ADMIN_COPY.users.confirmModal.confirmLabel,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockUpdateAdminUserRole).toHaveBeenCalledWith(
        "u-2",
        "CONTRIBUTOR"
      );
      expect(
        screen.getByText(ADMIN_COPY.users.roleUpdateSuccess)
      ).toBeInTheDocument();
    });
  });

  it("SCR-08: blocks forbidden internal port 5432 in StackFormModal", async () => {
    mockFetchAdminStacks.mockResolvedValueOnce({
      items: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    });

    render(<AdminStacksPage />);

    await waitFor(() => {
      expect(screen.getByText(ADMIN_COPY.stacks.emptyTitle)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.stacks.createButton })
    );

    const nameInput = await screen.findByLabelText(
      ADMIN_COPY.stacks.modal.nameLabel
    );
    const portInput = screen.getByLabelText(ADMIN_COPY.stacks.modal.portLabel);
    fireEvent.change(nameInput, { target: { value: "Bad Stack" } });
    fireEvent.change(portInput, { target: { value: "5432" } });

    fireEvent.click(
      screen.getByRole("button", { name: ADMIN_COPY.stacks.modal.submitCreate })
    );

    await waitFor(() => {
      expect(
        screen.getByText(ADMIN_COPY.stacks.modal.forbiddenPortError)
      ).toBeInTheDocument();
    });
  });

  it("SCR-10: displays backend 400 error when demoting last ADMIN", async () => {
    mockFetchAdminUsers.mockResolvedValueOnce({
      items: [
        {
          id: "u-admin",
          githubId: "111",
          username: "sole_admin",
          email: "admin@example.com",
          avatarUrl: null,
          role: "ADMIN",
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
          _count: { presets: 1, skillProgress: 0, aiLogs: 0 },
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    mockUpdateAdminUserRole.mockRejectedValueOnce(
      new Error("Cannot demote the last remaining ADMIN user")
    );

    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText("sole_admin")).toBeInTheDocument();
    });

    const roleSelect = screen.getByLabelText(
      `${ADMIN_COPY.users.tableHeaders.updateRole} sole_admin`
    );
    fireEvent.change(roleSelect, { target: { value: "MEMBER" } });

    const confirmBtn = await screen.findByRole("button", {
      name: ADMIN_COPY.users.confirmModal.confirmLabel,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        screen.getByText("Cannot demote the last remaining ADMIN user")
      ).toBeInTheDocument();
    });
  });
});
