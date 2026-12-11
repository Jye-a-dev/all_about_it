import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PresetDetailDrawer from "@/components/presets/preset-detail-drawer";
import { PRESETS_COPY } from "@/constants/copy";
import { ApiError } from "@/lib/api-client";
import {
  exportPresetToDrive,
  exportPresetToGitHub,
  fetchDriveAuthUrl,
} from "@/lib/presets-api";
import { isSafeExternalUrl } from "@/lib/security-guard";
import type { PresetRecord } from "@/types/calculator";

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

describe("SCR-04 Preset Export Flow (task[001]-021)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sends X-Requested-With and X-CSRF-Token headers on POST /api/v1/export/github and /drive", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            provider: "github",
            repoName: "my-repo",
            fullName: "alice/my-repo",
            htmlUrl: "https://github.com/alice/my-repo",
            isPrivate: true,
            filesExported: ["README.md"],
            exportedAt: "2026-12-11T00:00:00.000Z",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const ghResult = await exportPresetToGitHub({
      presetId: SAMPLE_PRESET.id,
      repoName: "my-repo",
      isPrivate: true,
    });
    expect(isSafeExternalUrl(ghResult.htmlUrl)).toBe(true);

    const ghCallInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const ghHeaders = ghCallInit.headers as Headers;
    expect(ghHeaders.get("X-Requested-With")).toBe("XMLHttpRequest");
    expect(ghHeaders.get("X-CSRF-Token")).toBeTruthy();

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            provider: "google_drive",
            folderId: "folder-123",
            folderName: "AllAboutIT - SaaS",
            folderUrl: "https://drive.google.com/drive/folders/folder-123",
            filesExported: ["README.md"],
            exportedAt: "2026-12-11T00:00:00.000Z",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const driveResult = await exportPresetToDrive({
      presetId: SAMPLE_PRESET.id,
      googleDriveAccessToken: "ya29.test_drive_token",
    });
    expect(isSafeExternalUrl(driveResult.folderUrl)).toBe(true);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/export/drive");
    const driveCallInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    const driveHeaders = driveCallInit.headers as Headers;
    expect(driveHeaders.get("X-Requested-With")).toBe("XMLHttpRequest");
    expect(driveHeaders.get("X-CSRF-Token")).toBeTruthy();
  });

  it("exports preset to GitHub from PresetDetailDrawer and renders safe external link", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            provider: "github",
            repoName: "saas-edtech-modular-stack",
            fullName: "alice/saas-edtech-modular-stack",
            htmlUrl: "https://github.com/alice/saas-edtech-modular-stack",
            isPrivate: true,
            filesExported: ["README.md", "AGENTS.md", "docker-compose.yml", "gateway/Caddyfile", ".env.example"],
            exportedAt: "2026-12-11T00:00:00.000Z",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<PresetDetailDrawer preset={SAMPLE_PRESET} onClose={vi.fn()} />);

    const repoInput = screen.getByLabelText(
      PRESETS_COPY.detailDrawer.githubRepoLabel
    ) as HTMLInputElement;
    expect(repoInput.value).toBe("saas-edtech-modular-stack");

    fireEvent.click(
      screen.getByRole("button", {
        name: PRESETS_COPY.detailDrawer.exportGithubLabel,
      })
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "alice/saas-edtech-modular-stack"
      );
    });

    const link = screen.getByRole("link", {
      name: PRESETS_COPY.detailDrawer.openExportedLinkLabel,
    });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/alice/saas-edtech-modular-stack"
    );
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows clear message when GitHub account is not linked (GITHUB_ACCOUNT_NOT_LINKED)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          statusCode: 400,
          error: "GITHUB_ACCOUNT_NOT_LINKED",
          message: "GitHub account is not linked.",
        }),
        { status: 400, headers: { "content-type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<PresetDetailDrawer preset={SAMPLE_PRESET} onClose={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: PRESETS_COPY.detailDrawer.exportGithubLabel,
      })
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        PRESETS_COPY.detailDrawer.githubNotLinkedError
      );
    });
  });

  it("handles GOOGLE_DRIVE_AUTH_REQUIRED and exports to Google Drive with drive.file token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            statusCode: 400,
            error: "GOOGLE_DRIVE_AUTH_REQUIRED",
            message: "Google Drive authorization required",
            authUrl:
              "https://accounts.google.com/o/oauth2/v2/auth?scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file",
          }),
          { status: 400, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              provider: "google_drive",
              folderId: "folder-999",
              folderName: "AllAboutIT - SaaS EdTech Modular Stack",
              folderUrl: "https://drive.google.com/drive/folders/folder-999",
              filesExported: ["README.md", "AGENTS.md", "docker-compose.yml", "Caddyfile", ".env.example"],
              exportedAt: "2026-12-11T00:00:00.000Z",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<PresetDetailDrawer preset={SAMPLE_PRESET} onClose={vi.fn()} />);

    // First attempt without token triggers GOOGLE_DRIVE_AUTH_REQUIRED and surfaces drive.file auth link
    fireEvent.click(
      screen.getByRole("button", {
        name: PRESETS_COPY.detailDrawer.exportDriveLabel,
      })
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        PRESETS_COPY.detailDrawer.driveAuthRequiredError
      );
    });

    const authLink = screen.getByRole("link", {
      name: PRESETS_COPY.detailDrawer.driveOpenAuthLinkLabel,
    });
    expect(authLink).toHaveAttribute(
      "href",
      expect.stringContaining("drive.file")
    );

    // Enter token in memory and re-export
    const tokenInput = screen.getByLabelText(
      PRESETS_COPY.detailDrawer.driveTokenLabel
    );
    fireEvent.change(tokenInput, {
      target: { value: "ya29.scoped_drive_file_token" },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: PRESETS_COPY.detailDrawer.exportDriveLabel,
      })
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "AllAboutIT - SaaS EdTech Modular Stack"
      );
    });

    const folderLink = screen.getByRole("link", {
      name: PRESETS_COPY.detailDrawer.openExportedLinkLabel,
    });
    expect(folderLink).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/folders/folder-999"
    );
    // Ensure Drive token is never persisted in localStorage
    expect(window.localStorage.length).toBe(0);
  });

  it("fetches drive.file auth URL via GET /api/v1/export/drive/auth-url", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            authUrl:
              "https://accounts.google.com/o/oauth2/v2/auth?scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file",
            scope: "https://www.googleapis.com/auth/drive.file",
            expiresInSeconds: 300,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const authRes = await fetchDriveAuthUrl();
    expect(authRes.scope).toBe("https://www.googleapis.com/auth/drive.file");
    expect(isSafeExternalUrl(authRes.authUrl)).toBe(true);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
    expect(ApiError).toBeDefined();
  });
});
