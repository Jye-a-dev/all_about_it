import { apiFetch } from "@/lib/api-client";
import type {
  CalculatorRegistryResponse,
  CalculatorScale,
  CreatePresetRequest,
  EstimateArchitectureRequest,
  EstimateArchitectureResult,
  PresetRecord,
  ValidatedCombination,
} from "@/types/calculator";
import type { PaginatedStacksResult } from "@/types/skills";

export async function fetchCalculatorRegistry(): Promise<CalculatorRegistryResponse> {
  const response = await apiFetch<CalculatorRegistryResponse>(
    "/api/v1/registry",
    {
      method: "GET",
    }
  );
  return response.data;
}

export async function fetchCalculatorCombinations(params?: {
  field?: string;
  scale?: CalculatorScale;
  search?: string;
}): Promise<ValidatedCombination[]> {
  const searchParams = new URLSearchParams();
  if (params?.field) searchParams.set("field", params.field);
  if (params?.scale) searchParams.set("scale", params.scale);
  if (params?.search) searchParams.set("search", params.search);

  const query = searchParams.toString();
  const response = await apiFetch<ValidatedCombination[]>(
    `/api/v1/calculator/combinations${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

export async function fetchCalculatorStacks(params?: {
  layer?: string;
  search?: string;
  limit?: number;
}): Promise<PaginatedStacksResult> {
  const searchParams = new URLSearchParams();
  if (params?.layer) searchParams.set("layer", params.layer);
  if (params?.search) searchParams.set("search", params.search);
  searchParams.set("limit", String(params?.limit ?? 100));

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedStacksResult>(
    `/api/v1/stacks${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

export async function estimateArchitecture(
  payload: EstimateArchitectureRequest
): Promise<EstimateArchitectureResult> {
  const response = await apiFetch<EstimateArchitectureResult>(
    "/api/v1/calculator/estimate",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return response.data;
}

export async function createPreset(
  payload: CreatePresetRequest
): Promise<PresetRecord> {
  const response = await apiFetch<PresetRecord>("/api/v1/presets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data;
}
