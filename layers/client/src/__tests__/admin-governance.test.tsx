import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminStacksPage from "@/app/(admin)/admin/stacks/page";
import AdminSyncLogsPage from "@/app/(admin)/admin/sync-logs/page";
import AdminUsersPage from "@/app/(admin)/admin/users/page";
import { ADMIN_COPY } from "@/constants/copy";

const mockFetchAdminStacks = vi.fn();
const mockUpdateAdminStackDetail = vi.fn();
const mockFetchAdminSyncLogs = vi.fn();
const mockFetchAdminSyncLogById = vi.fn();
const mockFetchAdminUsers = vi.fn();
const mockUpdateAdminUserRole = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/admin-api", () => ({
  fetchAdminStacks: (params?: unknown) => mockFetchAdminStacks(params),
  createAdminStack: vi.fn(),
  updateAdminStack: vi.fn(),
  updateAdminStackDetail: (id: string, payload: unknown) =>
    mockUpdateAdminStackDetail(id, payload),
  archiveAdminStack: vi.fn(),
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

  it("SCR-08: renders stacks without create/archive buttons and allows CRUD detail with locked root fields", async () => {
    mockFetchAdminStacks.mockResolvedValue({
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
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    mockUpdateAdminStackDetail.mockResolvedValue({
      id: "st-1",
      slug: "server-nestjs",
    });

    render(<AdminStacksPage />);

    await waitFor(() => {
      expect(screen.getByText("NestJS")).toBeInTheDocument();
      expect(screen.getByText("server-nestjs")).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("button", { name: /\+ Thêm Framework/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: ADMIN_COPY.stacks.archiveLabel })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /CRUD Chi tiết/i }));

    const lockedName = await screen.findByLabelText("Tên Framework *");
    expect(lockedName).toBeDisabled();
    expect(screen.getByLabelText("Tầng kiến trúc *")).toBeDisabled();
    expect(screen.getByLabelText("Ngôn ngữ")).toBeDisabled();
    expect(screen.getByLabelText("Port mặc định")).toBeDisabled();
    expect(screen.getByLabelText("Repo URL (GitHub)")).toBeDisabled();

    fireEvent.change(
      screen.getByLabelText(/Tổng quan & Vai trò kiến trúc/i),
      { target: { value: "NestJS modular architecture" } }
    );
    fireEvent.click(screen.getByRole("button", { name: /Lưu chi tiết/i }));

    await waitFor(() => {
      expect(mockUpdateAdminStackDetail).toHaveBeenCalledWith("st-1", {
        architectureOverview: "NestJS modular architecture",
        whenToUse: null,
        whenToAvoid: null,
        detailNotes: null,
      });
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

  it("SCR-08: renders empty state when no stacks match", async () => {
    mockFetchAdminStacks.mockResolvedValueOnce({
      items: [],
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
    });

    render(<AdminStacksPage />);

    await waitFor(() => {
      expect(screen.getByText(ADMIN_COPY.stacks.emptyTitle)).toBeInTheDocument();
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

  it("SCR-08: renders stacks without React unique key warning even when item.id is missing", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetchAdminStacks.mockResolvedValueOnce({
      items: [
        {
          id: undefined,
          slug: "client-nextjs",
          layer: "client",
          name: "Next.js",
          language: "TypeScript",
          repoUrl: "https://github.com/vercel/next.js",
          defaultPort: 5000,
          byColor: "black",
          archType: "SSR",
          scaleTags: ["Start Up"],
          ratingScore: 9.8,
          status: "APPROVED",
          isActive: true,
        },
        {
          id: "",
          slug: "",
          layer: "server",
          name: "Fastify",
          language: "TypeScript",
          repoUrl: null,
          defaultPort: 3000,
          byColor: null,
          archType: null,
          scaleTags: [],
          ratingScore: 8.5,
          status: "APPROVED",
          isActive: true,
        },
      ],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });

    render(<AdminStacksPage />);

    await waitFor(() => {
      expect(screen.getByText("Next.js")).toBeInTheDocument();
      expect(screen.getByText("Fastify")).toBeInTheDocument();
    });

    const keyWarnings = consoleErrorSpy.mock.calls.filter((args) =>
      args.some(
        (arg) =>
          typeof arg === "string" &&
          arg.includes('unique "key" prop')
      )
    );
    expect(keyWarnings).toHaveLength(0);
    consoleErrorSpy.mockRestore();
  });
});
