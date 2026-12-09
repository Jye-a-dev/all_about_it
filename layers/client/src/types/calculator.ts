export type CalculatorScale = "Solo" | "ĐAMH" | "ĐATN" | "Start Up";

export type TrafficTier = "low" | "medium" | "high";

export interface ValidatedCombination {
  slug?: string;
  field: string;
  name: string;
  explain: string | null;
  formula: string | null;
  scale: string | null;
  startUp: string | null;
  damh: string | null;
  datn: string | null;
}

export interface ParsedNoteColorRow {
  code: string;
  group: string;
}

export interface ParsedNoteTermRow {
  term: string;
  explanation: string;
}

export interface ParsedNoteData {
  colors: ParsedNoteColorRow[];
  terms: ParsedNoteTermRow[];
}

export interface ParsedTutorialRule {
  section: string;
  key: string;
  value: string;
  note: string | null;
}

export interface ParsedCalculatorRule {
  category: string;
  key: string;
  label: string;
  value: string;
  description: string | null;
}

export interface CalculatorRegistryResponse {
  versionHash: string | null;
  syncedAt: string | null;
  combinations: ValidatedCombination[];
  notes: ParsedNoteData;
  tutorial: ParsedTutorialRule[];
  calculator: ParsedCalculatorRule[];
}

export interface CombinationMatch extends ValidatedCombination {
  matchScore: number;
}

export interface CompatibilityIssue {
  code: string;
  severity: "error" | "warning";
  layer?: string;
  slugs?: string[];
  message: string;
}

export interface CompatibilityReport {
  score: number;
  conflicts: CompatibilityIssue[];
  warnings: CompatibilityIssue[];
}

export interface OverEngineeringWarning {
  code: string;
  severity: "warning";
  message: string;
  suggestion: string;
}

export interface RecommendedStackItem {
  slug: string;
  layer: string;
  name: string;
  language: string | null;
  defaultPort: number | null;
  ratingScore: number;
  archType: string | null;
}

export interface InfrastructureContainer {
  name: string;
  layer: string;
  port: number | null;
  role: string;
}

export interface InfrastructureEstimate {
  architecturePattern: string;
  containers: InfrastructureContainer[];
  estimatedMonthlyCostUsd: {
    min: number;
    max: number;
  };
  recommendedHosting: string;
  envPreview: Record<string, string>;
}

export interface EstimateArchitectureRequest {
  scale: CalculatorScale;
  field?: string;
  domain?: string;
  stackSlugs?: string[];
  trafficTier?: TrafficTier;
}

export interface EstimateArchitectureResult {
  scale: CalculatorScale;
  field: string | null;
  domain: string | null;
  trafficTier: TrafficTier;
  selectedStacks: RecommendedStackItem[];
  compatibility: CompatibilityReport;
  overEngineeringWarnings: OverEngineeringWarning[];
  recommendedCombinations: CombinationMatch[];
  recommendedStacks: RecommendedStackItem[];
  infrastructureEstimate: InfrastructureEstimate;
  cliCommand: string;
  cached: boolean;
}

export interface CreatePresetRequest {
  title: string;
  field?: string;
  domain?: string;
  scale: CalculatorScale;
  selectedLayersJson: Record<string, string | string[]>;
  generatedEnv?: string;
}

export interface PresetRecord {
  id: string;
  ownerId: string;
  title: string;
  field: string | null;
  domain: string | null;
  scale: string;
  selectedLayersJson: Record<string, string | string[]>;
  generatedEnv: string | null;
  createdAt: string;
  updatedAt: string;
}
