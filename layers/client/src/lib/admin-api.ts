import type { Role } from "@/config/rbac.config";
import { apiFetch } from "@/lib/api-client";
import type {
  AdminDashboardStats,
  AdminUserRecord,
  AsyncSyncAcceptedResponse,
  BackgroundSyncAcceptedResponse,
  CreateTechStackRequest,
  PaginatedAdminUsersResult,
  PaginatedSyncLogsResult,
  SyncExecutionResponse,
  SyncLogRecord,
  SyncSource,
  SyncSourcesResponse,
  SyncStatus,
  TemplateStatus,
  TriggerSyncRequest,
  UpdateStackDetailRequest,
  UpdateTechStackRequest,
} from "@/types/admin";
import type { PaginatedStacksResult, TechStackItem } from "@/types/skills";

export async function fetchAdminStats(): Promise<AdminDashboardStats> {
  const response = await apiFetch<AdminDashboardStats>("/api/v1/admin/stats", {
    method: "GET",
  });
  return response.data;
}

export async function fetchAdminSyncSources(): Promise<SyncSourcesResponse> {
  const response = await apiFetch<SyncSourcesResponse>(
    "/api/v1/admin/sync/sources",
    { method: "GET" }
  );
  return response.data;
}

export async function triggerAdminSync(
  payload: TriggerSyncRequest
): Promise<
  | SyncExecutionResponse
  | AsyncSyncAcceptedResponse
  | BackgroundSyncAcceptedResponse
> {
  const response = await apiFetch<
    | SyncExecutionResponse
    | AsyncSyncAcceptedResponse
    | BackgroundSyncAcceptedResponse
  >("/api/v1/admin/sync", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function fetchAdminSyncLogs(params?: {
  page?: number;
  limit?: number;
  source?: SyncSource | "";
  status?: SyncStatus | "";
}): Promise<PaginatedSyncLogsResult> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.source) searchParams.set("source", params.source);
  if (params?.status) searchParams.set("status", params.status);

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedSyncLogsResult>(
    `/api/v1/admin/sync/logs${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

export async function fetchAdminSyncLogById(
  id: string
): Promise<SyncLogRecord> {
  const response = await apiFetch<SyncLogRecord>(
    `/api/v1/admin/sync/logs/${id}`,
    { method: "GET" }
  );
  return response.data;
}

export async function deleteAdminSyncLogs(
  ids: string[]
): Promise<{ deletedCount: number }> {
  const response = await apiFetch<{ deletedCount: number }>(
    "/api/v1/admin/sync/logs",
    {
      method: "DELETE",
      body: JSON.stringify({ ids }),
    }
  );
  return response.data;
}

export async function fetchAdminStacks(params?: {
  page?: number;
  limit?: number;
  layer?: string;
  status?: TemplateStatus | "";
  search?: string;
}): Promise<PaginatedStacksResult> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.layer) searchParams.set("layer", params.layer);
  if (params?.status) searchParams.set("status", params.status);
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedStacksResult>(
    `/api/v1/stacks${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  const rawItems = response.data?.items ?? [];
  const normalizedItems = rawItems.map((raw, idx) => ({
    ...raw,
    id:
      raw.id && String(raw.id).trim().length > 0
        ? raw.id
        : raw.slug || `${raw.layer ?? "stack"}-${raw.name ?? "item"}-${idx}`,
  }));
  return {
    ...response.data,
    items: normalizedItems,
  };
}

export async function createAdminStack(
  payload: CreateTechStackRequest
): Promise<TechStackItem> {
  const response = await apiFetch<TechStackItem>("/api/v1/stacks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function updateAdminStack(
  id: string,
  payload: UpdateTechStackRequest
): Promise<TechStackItem> {
  const response = await apiFetch<TechStackItem>(`/api/v1/stacks/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function updateAdminStackDetail(
  id: string,
  payload: UpdateStackDetailRequest
): Promise<TechStackItem> {
  const response = await apiFetch<TechStackItem>(`/api/v1/stacks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function archiveAdminStack(id: string): Promise<TechStackItem> {
  const response = await apiFetch<TechStackItem>(`/api/v1/stacks/${id}`, {
    method: "DELETE",
  });
  return response.data;
}

export async function fetchAdminUsers(params?: {
  page?: number;
  limit?: number;
  role?: Role | "";
  search?: string;
}): Promise<PaginatedAdminUsersResult> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.role) searchParams.set("role", params.role);
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedAdminUsersResult>(
    `/api/v1/admin/users${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

export async function updateAdminUserRole(
  id: string,
  role: Role
): Promise<AdminUserRecord> {
  const response = await apiFetch<AdminUserRecord>(
    `/api/v1/admin/users/${id}/role`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }
  );
  return response.data;
}

export interface TelemetrySyncResult {
  updatedCount?: number;
  updated?: number;
  staleCount?: number;
  skippedCount?: number;
  failedRepos?: Array<{
    slug: string;
    repoUrl: string;
    status?: number;
    reason: string;
  }>;
  durationMs?: number;
  message?: string;
}

export async function triggerAdminTelemetrySync(): Promise<TelemetrySyncResult> {
  const response = await apiFetch<TelemetrySyncResult>(
    "/api/v1/admin/telemetry/sync",
    {
      method: "POST",
      body: JSON.stringify({}),
    }
  );
  return response.data;
}
