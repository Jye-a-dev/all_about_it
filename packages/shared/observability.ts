export type ObservabilityLayer =
  | 'edge'
  | 'client'
  | 'server'
  | 'ai'
  | 'db'
  | 'cache'
  | 'cli';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';

export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_HEADER_CANONICAL = 'X-Request-Id';

export interface StructuredLogError {
  name?: string;
  message: string;
  stack?: string;
}

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  layer: ObservabilityLayer;
  service: string;
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userId?: string;
  message: string;
  error?: StructuredLogError;
}

export type HealthStatusValue = 'ok' | 'degraded' | 'error';
export type HealthCheckState = 'up' | 'down';

export interface HealthCheckDetail {
  status: HealthCheckState;
  latencyMs?: number;
  detail?: string;
}

export interface StandardHealthResponse {
  status: HealthStatusValue;
  layer: ObservabilityLayer;
  service: string;
  timestamp: string;
  uptimeSec: number;
  checks: Record<string, HealthCheckDetail>;
}

export const SENSITIVE_LOG_FIELD_NAMES = [
  'authorization',
  'cookie',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'githubAccessTokenEncrypted',
  'GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
] as const;

export const PINO_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.body.password',
  'req.body.token',
  'req.body.accessToken',
  'req.body.refreshToken',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
  'githubAccessTokenEncrypted',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.githubAccessTokenEncrypted',
  '*.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
] as const;
