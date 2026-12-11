import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PresetsPage from "@/app/(portal)/user/presets/page";
import { PRESETS_COPY } from "@/constants/copy";
import { ApiError } from "@/lib/api-client";
import type { PresetRecord } from "@/types/calculator";

vi.mock("@/components/auth", () => ({
  RoleGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockFetchMyPresets = vi.fn();
const mockUpdatePreset = vi.fn();
const mockDeletePreset = vi.fn();

vi.mock("@/lib/presets-api", () => ({
  fetchMyPresets: (params?: unknown) => mockFetchMyPresets(params),
  updatePreset: (id: string, payload: unknown) => mockUpdatePreset(id, payload),
  deletePreset: (id: string) => mockDeletePreset(id),
}));

const SAMPLE_PRESET: PresetRecord = {
  id: "preset-uuid-1",
  ownerId: "user-1",
  title: "SaaS EdTech Modular Stack",
  field: "Web",
  domain: "EdTech",
  scale: "ĐATN",
  selectedLayersJson: {
    client: "client-nextjs",
    server: "server-nestjs",
  },
  generatedEnv: "CL_USER_PORT=5000\nSERVER_PORT=3000",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
};

describe("SCR-06 My Presets (/user/presets)", () => {
  const writeTextMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });
  });

  it("renders presets list, copies .env, and deletes a preset via confirmation modal", async () => {
    mockFetchMyPresets.mockResolvedValue([SAMPLE_PRESET]);
    mockDeletePreset.mockResolvedValue(SAMPLE_PRESET);

    render(<PresetsPage />);

    await waitFor(() => {
      expect(screen.getByText("SaaS EdTech Modular Stack")).toBeInTheDocument();
    });

    expect(
      screen.getByText("npx allaboutit init --preset preset-uuid-1")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: PRESETS_COPY.copyEnvLabel }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        "CL_USER_PORT=5000\nSERVER_PORT=3000"
      );
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: `${PRESETS_COPY.deleteLabel} SaaS EdTech Modular Stack`,
      })
    );

    const confirmBtn = await screen.findByRole("button", {
      name: PRESETS_COPY.deleteModal.confirmLabel,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockDeletePreset).toHaveBeenCalledWith("preset-uuid-1");
    });

    await waitFor(() => {
      expect(
        screen.queryByText("SaaS EdTech Modular Stack")
      ).not.toBeInTheDocument();
    });
  });

  it("displays empty state when user has no presets", async () => {
    mockFetchMyPresets.mockResolvedValue([]);

    render(<PresetsPage />);

    await waitFor(() => {
      expect(screen.getByText(PRESETS_COPY.emptyTitle)).toBeInTheDocument();
    });
  });

  it("displays forbidden error message and retry button when API returns 403", async () => {
    mockFetchMyPresets.mockRejectedValue(new ApiError("Forbidden", 403));

    render(<PresetsPage />);

    await waitFor(() => {
      expect(screen.getByText(PRESETS_COPY.forbiddenError)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: PRESETS_COPY.retryLabel })
    ).toBeInTheDocument();
  });

  it("opens detail drawer with locked ports and edits preset via PUT", async () => {
    const updatedPreset: PresetRecord = {
      ...SAMPLE_PRESET,
      title: "Updated Modular Stack",
    };
    mockFetchMyPresets.mockResolvedValue([SAMPLE_PRESET]);
    mockUpdatePreset.mockResolvedValue(updatedPreset);

    render(<PresetsPage />);

    await waitFor(() => {
      expect(screen.getByText("SaaS EdTech Modular Stack")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: PRESETS_COPY.viewDetailsLabel })
    );

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: PRESETS_COPY.detailDrawer.title })
      ).toBeInTheDocument();
      expect(screen.getByText(":5000")).toBeInTheDocument();
      expect(screen.getByText(":3000")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: PRESETS_COPY.detailDrawer.closeAriaLabel,
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: `${PRESETS_COPY.editLabel} SaaS EdTech Modular Stack`,
      })
    );

    const titleInput = await screen.findByLabelText(
      PRESETS_COPY.editModal.titleLabel
    );
    fireEvent.change(titleInput, { target: { value: "Updated Modular Stack" } });
    fireEvent.click(
      screen.getByRole("button", { name: PRESETS_COPY.editModal.submitLabel })
    );

    await waitFor(() => {
      expect(mockUpdatePreset).toHaveBeenCalledWith(
        "preset-uuid-1",
        expect.objectContaining({ title: "Updated Modular Stack" })
      );
      expect(screen.getByText("Updated Modular Stack")).toBeInTheDocument();
    });
  });

  it("displays 422 validation error when updating preset fails", async () => {
    mockFetchMyPresets.mockResolvedValue([SAMPLE_PRESET]);
    mockUpdatePreset.mockRejectedValue(
      new ApiError("Invalid stackSlug in selectedLayersJson", 422)
    );

    render(<PresetsPage />);

    await waitFor(() => {
      expect(screen.getByText("SaaS EdTech Modular Stack")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: `${PRESETS_COPY.editLabel} SaaS EdTech Modular Stack`,
      })
    );

    const submitBtn = await screen.findByRole("button", {
      name: PRESETS_COPY.editModal.submitLabel,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText("Invalid stackSlug in selectedLayersJson")
      ).toBeInTheDocument();
    });
  });
});
