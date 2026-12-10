export type DependencyState = "up" | "down";

export interface HealthStatus {
  status: "ok" | "degraded";
  uptime: number;
  environment: string;
  timestamp: string;
  services: {
    database: DependencyState;
    redis: DependencyState;
  };
}

export interface RegistryCombination {
  id?: string;
  slug?: string;
  name?: string;
  field?: string;
  scale?: string;
  stacks?: Record<string, unknown>;
}

export interface ActiveRegistryResponse {
  versionHash: string | null;
  syncedAt: string | null;
  combinations: RegistryCombination[];
  notes: {
    colors: unknown[];
    terms: unknown[];
  };
  tutorial: unknown[];
  calculator: unknown[];
}
