import { apiFetch } from "@/lib/api-client";
import type { CalculatorScale, PresetRecord } from "@/types/calculator";

export interface QueryPresetsParams {
  search?: string;
  scale?: CalculatorScale | "";
}

export interface UpdatePresetRequest {
  title?: string;
  field?: string;
  domain?: string;
  scale?: CalculatorScale;
  selectedLayersJson?: Record<string, string | string[]>;
  generatedEnv?: string;
}

export async function fetchMyPresets(
  params?: QueryPresetsParams
): Promise<PresetRecord[]> {
  const searchParams = new URLSearchParams();
  if (params?.search?.trim()) {
    searchParams.set("search", params.search.trim());
  }
  if (params?.scale) {
    searchParams.set("scale", params.scale);
  }
  const query = searchParams.toString();
  const response = await apiFetch<PresetRecord[]>(
    `/api/v1/presets${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

export async function fetchPresetById(id: string): Promise<PresetRecord> {
  const response = await apiFetch<PresetRecord>(`/api/v1/presets/${id}`, {
    method: "GET",
  });
  return response.data;
}

export async function updatePreset(
  id: string,
  payload: UpdatePresetRequest
): Promise<PresetRecord> {
  const response = await apiFetch<PresetRecord>(`/api/v1/presets/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function deletePreset(id: string): Promise<PresetRecord> {
  const response = await apiFetch<PresetRecord>(`/api/v1/presets/${id}`, {
    method: "DELETE",
  });
  return response.data;
}

export interface ExportGithubRequest {
  presetId: string;
  repoName: string;
  description?: string;
  isPrivate?: boolean;
}

export interface GithubExportResult {
  provider: "github";
  repoName: string;
  fullName: string;
  htmlUrl: string;
  isPrivate: boolean;
  filesExported: string[];
  exportedAt: string;
}

export interface DriveAuthUrlResult {
  authUrl: string;
  scope: string;
  expiresInSeconds: number;
}

export interface ExportDriveRequest {
  presetId: string;
  folderName?: string;
  googleDriveAccessToken?: string;
}

export interface DriveExportResult {
  provider: "google_drive";
  folderId: string;
  folderName: string;
  folderUrl: string;
  filesExported: string[];
  exportedAt: string;
}

export async function exportPresetToGitHub(
  payload: ExportGithubRequest
): Promise<GithubExportResult> {
  const response = await apiFetch<GithubExportResult>("/api/v1/export/github", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function fetchDriveAuthUrl(): Promise<DriveAuthUrlResult> {
  const response = await apiFetch<DriveAuthUrlResult>(
    "/api/v1/export/drive/auth-url",
    {
      method: "GET",
    }
  );
  return response.data;
}

export async function exportPresetToDrive(
  payload: ExportDriveRequest
): Promise<DriveExportResult> {
  const response = await apiFetch<DriveExportResult>("/api/v1/export/drive", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data;
}
