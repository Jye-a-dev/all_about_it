import { apiFetch } from "@/lib/api-client";
import type {
  PaginatedStacksResult,
  SkillNodeDetail,
  SkillTreeResponse,
  TechStackItem,
  UpdateSkillProgressResponse,
} from "@/types/skills";

export async function fetchSkillTree(track?: string): Promise<SkillTreeResponse> {
  const path = track
    ? `/api/v1/skills/tree?track=${encodeURIComponent(track)}`
    : "/api/v1/skills/tree";
  const response = await apiFetch<SkillTreeResponse>(path, { method: "GET" });
  return response.data;
}

export async function fetchSkillNodeDetail(
  idOrSlug: string
): Promise<SkillNodeDetail> {
  const response = await apiFetch<SkillNodeDetail>(
    `/api/v1/skills/nodes/${encodeURIComponent(idOrSlug)}`,
    { method: "GET" }
  );
  return response.data;
}

export async function updateSkillProgress(
  nodeId: string,
  completed: boolean
): Promise<UpdateSkillProgressResponse> {
  const response = await apiFetch<UpdateSkillProgressResponse>(
    "/api/v1/skills/progress",
    {
      method: "PUT",
      body: JSON.stringify({ nodeId, completed }),
    }
  );
  return response.data;
}

export interface SaveSkillNodeRequest {
  pillar?: string;
  language: string;
  level?: string;
  topic?: string;
  orderIndex?: number;
  title: string;
  summary?: string;
  practiceNote?: string;
  referenceUrl?: string | null;
  byColor?: string | null;
}

export interface UpdateSkillNodeDetailRequest {
  summary?: string | null;
  practiceNote?: string | null;
  contentMd?: string | null;
}

export async function createAdminSkillNode(
  payload: SaveSkillNodeRequest
): Promise<SkillNodeDetail> {
  const response = await apiFetch<SkillNodeDetail>(
    "/api/v1/admin/skills/nodes",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return response.data;
}

export async function updateAdminSkillNode(
  id: string,
  payload: UpdateSkillNodeDetailRequest | Partial<SaveSkillNodeRequest>
): Promise<SkillNodeDetail> {
  const response = await apiFetch<SkillNodeDetail>(
    `/api/v1/admin/skills/nodes/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return response.data;
}

export async function deleteAdminSkillNode(
  id: string
): Promise<{ deleted: boolean; id: string }> {
  const response = await apiFetch<{ deleted: boolean; id: string }>(
    `/api/v1/admin/skills/nodes/${id}`,
    {
      method: "DELETE",
    }
  );
  return response.data;
}

export interface FetchTechStacksParams {
  page?: number;
  limit?: number;
  layer?: string;
  search?: string;
  scale?: string;
  byColor?: string;
  status?: string;
}

export async function fetchTechStacks(
  params?: FetchTechStacksParams
): Promise<PaginatedStacksResult> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  searchParams.set("limit", String(params?.limit ?? 100));
  if (params?.layer) searchParams.set("layer", params.layer);
  if (params?.search) searchParams.set("search", params.search);
  if (params?.scale) searchParams.set("scale", params.scale);
  if (params?.byColor) searchParams.set("byColor", params.byColor);
  if (params?.status) searchParams.set("status", params.status);

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedStacksResult>(
    `/api/v1/stacks${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}

const MAX_STACK_PAGES = 20;

export async function fetchAllTechStacks(
  params?: Omit<FetchTechStacksParams, "page" | "limit">
): Promise<TechStackItem[]> {
  const firstPage = await fetchTechStacks({
    ...params,
    page: 1,
    limit: 100,
  });

  const totalPages = Math.min(firstPage.meta?.totalPages ?? 1, MAX_STACK_PAGES);
  const pages: PaginatedStacksResult[] = [firstPage];

  if (totalPages > 1) {
    const remainingPromises: Promise<PaginatedStacksResult>[] = [];
    for (let page = 2; page <= totalPages; page += 1) {
      remainingPromises.push(
        fetchTechStacks({
          ...params,
          page,
          limit: 100,
        })
      );
    }
    const remainingPages = await Promise.all(remainingPromises);
    pages.push(...remainingPages);
  }

  const deduped = new Map<string, TechStackItem>();
  for (const pageResult of pages) {
    for (const raw of pageResult.items ?? []) {
      const normalizedId =
        raw.id && String(raw.id).trim().length > 0
          ? raw.id
          : raw.slug || `${raw.layer ?? "stack"}-${raw.name ?? "item"}`;
      const dedupeKey = normalizedId || raw.slug;
      if (!deduped.has(dedupeKey)) {
        deduped.set(dedupeKey, {
          ...raw,
          id: normalizedId,
        });
      }
    }
  }

  return Array.from(deduped.values());
}
