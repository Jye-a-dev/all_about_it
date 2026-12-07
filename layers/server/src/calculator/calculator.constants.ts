export const CALCULATOR_SCALES = ['Solo', 'ĐAMH', 'ĐATN', 'Start Up'] as const;
export type CalculatorScale = (typeof CALCULATOR_SCALES)[number];

export const TRAFFIC_TIERS = ['low', 'medium', 'high'] as const;
export type TrafficTier = (typeof TRAFFIC_TIERS)[number];

export const CALCULATOR_ESTIMATE_TTL_SECONDS = 3600;

export const COMPACT_SCALES = new Set<CalculatorScale>(['Solo', 'ĐAMH']);
export const PRODUCTION_SCALES = new Set<CalculatorScale>(['ĐATN', 'Start Up']);

export const CORE_STACK_LAYERS = new Set<string>(['client', 'server', 'ai']);
export const SINGLETON_CONFLICT_LAYERS = new Set<string>([
  'client',
  'server',
  'ai',
  'desktop',
  'mobile',
  'blockchain',
]);
export const RESERVED_HEAVY_LAYERS = new Set<string>(['blockchain', 'desktop', 'mobile']);

export const LOCKED_ENV_PORTS = {
  GATEWAY_HTTP_PORT: 80,
  GATEWAY_HTTPS_PORT: 443,
  CL_USER_PORT: 5000,
  SERVER_PORT: 3000,
  AI_PORT: 3100,
  POSTGRES_PORT: 5432,
  REDIS_PORT: 6379,
  DESKTOP_PORT: 7000,
  MOBILE_PORT: 8000,
  BLOCKCHAIN_PORT: 9000,
} as const;

export const TRAFFIC_COST_TABLE: Readonly<
  Record<TrafficTier, { baseMin: number; baseMax: number; perContainerMin: number; perContainerMax: number; hosting: string }>
> = {
  low: {
    baseMin: 5,
    baseMax: 15,
    perContainerMin: 2,
    perContainerMax: 5,
    hosting: 'Single VPS (2 vCPU / 4GB RAM) with Docker Compose & Caddy',
  },
  medium: {
    baseMin: 20,
    baseMax: 50,
    perContainerMin: 8,
    perContainerMax: 15,
    hosting: '4 vCPU / 8GB RAM VPS or Managed PaaS + Managed PostgreSQL & Redis',
  },
  high: {
    baseMin: 80,
    baseMax: 180,
    perContainerMin: 25,
    perContainerMax: 55,
    hosting: 'Multi-node Cloud Cluster + Managed PostgreSQL (pgvector) & Redis Cluster',
  },
};
