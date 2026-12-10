import { apiFetch } from "@/lib/api-client";
import type {
  PaginatedStacksResult,
  SkillNodeDetail,
  SkillTreeResponse,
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

export async function fetchTechStacks(params?: {
  byColor?: string;
  search?: string;
  limit?: number;
}): Promise<PaginatedStacksResult> {
  const searchParams = new URLSearchParams();
  if (params?.byColor) searchParams.set("byColor", params.byColor);
  if (params?.search) searchParams.set("search", params.search);
  searchParams.set("limit", String(params?.limit ?? 100));

  const query = searchParams.toString();
  const response = await apiFetch<PaginatedStacksResult>(
    `/api/v1/stacks${query ? `?${query}` : ""}`,
    { method: "GET" }
  );
  return response.data;
}
