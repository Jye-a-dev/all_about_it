export const SKILLS_NODES_CACHE_TTL_SECONDS = 300;
export const SKILLS_PROGRESS_CACHE_TTL_SECONDS = 300;

export function getSkillNodesCacheKey(track?: string): string {
  const normalizedTrack = track?.trim().toLowerCase();
  return `skills:tree:nodes:${normalizedTrack && normalizedTrack.length > 0 ? normalizedTrack : 'all'}`;
}

export function getUserProgressCacheKey(userId: string): string {
  return `skills:progress:user:${userId}`;
}
