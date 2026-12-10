import { apiFetch } from "@/lib/api-client";
import type { ActiveRegistryResponse, HealthStatus } from "@/types/portal";

export async function fetchSystemHealth(): Promise<HealthStatus> {
  const response = await apiFetch<HealthStatus>("/api/health", {
    method: "GET",
  });
  return response.data;
}

export async function fetchActiveRegistry(): Promise<ActiveRegistryResponse> {
  const response = await apiFetch<ActiveRegistryResponse>("/api/v1/registry", {
    method: "GET",
  });
  return response.data;
}
