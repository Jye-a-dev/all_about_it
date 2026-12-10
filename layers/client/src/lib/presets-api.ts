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

export interface PresetExportResult {
  provider: "github" | "drive";
  url?: string;
  message?: string;
}

export async function exportPresetToGitHub(
  presetId: string
): Promise<PresetExportResult> {
  const response = await apiFetch<PresetExportResult>("/api/v1/export/github", {
    method: "POST",
    body: JSON.stringify({ presetId }),
  });
  return response.data;
}

export async function exportPresetToDrive(
  presetId: string
): Promise<PresetExportResult> {
  const response = await apiFetch<PresetExportResult>("/api/v1/export/drive", {
    method: "POST",
    body: JSON.stringify({ presetId }),
  });
  return response.data;
}
