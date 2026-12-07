import type {
  ParsedCalculatorRule,
  ParsedNoteData,
  ParsedTutorialRule,
  ValidatedCombination,
} from '../cms/cms.types.js';
import type { CalculatorScale, TrafficTier } from './calculator.constants.js';

export interface ActiveRegistryResponse {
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
  severity: 'error' | 'warning';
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
  severity: 'warning';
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
