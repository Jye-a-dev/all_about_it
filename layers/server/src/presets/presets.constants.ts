export const VALID_PRESET_SCALES = ['Solo', 'ĐAMH', 'ĐATN', 'Start Up'] as const;

export type PresetScale = (typeof VALID_PRESET_SCALES)[number];

export const LOCKED_ENV_PORTS: Readonly<Record<string, number>> = {
  GATEWAY_HTTP_PORT: 80,
  GATEWAY_HTTPS_PORT: 443,
  CL_USER_PORT: 5000,
  CL_ADMIN_PORT: 5100,
  SERVER_PORT: 3000,
  PORT: 3000,
  AI_PORT: 3100,
  POSTGRES_PORT: 5432,
  REDIS_PORT: 6379,
  DESKTOP_PORT: 7000,
  MOBILE_PORT: 8000,
  BLOCKCHAIN_PORT: 9000,
};

export const RESERVED_LAYER_ENV_VARS: Readonly<Record<string, { varName: string; port: number }>> = {
  desktop: { varName: 'DESKTOP_PORT', port: 7000 },
  mobile: { varName: 'MOBILE_PORT', port: 8000 },
  blockchain: { varName: 'BLOCKCHAIN_PORT', port: 9000 },
};

export const DANGEROUS_ENV_KEYS: ReadonlySet<string> = new Set([
  'NODE_OPTIONS',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'PATH',
  'BASH_ENV',
  'ENV',
]);
