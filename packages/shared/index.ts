import envContract from './env-contract.json' with { type: 'json' };

export const LOCKED_PORTS = envContract.lockedPorts;
export const RESERVED_PORTS = envContract.reservedPorts as readonly number[];
export const RESERVED_PORT_VARS = envContract.reservedPortVars as readonly string[];
export const LOCAL_DEV_ONLY_VARS = envContract.local_dev_only as readonly string[];
export const PLACEHOLDER_PATTERNS = envContract.placeholderPatterns as readonly string[];

export type LayerContractKey = keyof typeof envContract.layers;

export const ENV_CONTRACT = envContract;

export function isReservedPort(port: number): boolean {
  return RESERVED_PORTS.includes(port);
}

export function containsPlaceholder(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => normalized.includes(pattern.toLowerCase()));
}

export * from './observability.js';
