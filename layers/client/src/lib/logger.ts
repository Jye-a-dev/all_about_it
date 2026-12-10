export type ClientLogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

export interface ClientStructuredLogError {
  name?: string;
  message: string;
  stack?: string;
}

export interface ClientStructuredLogEntry {
  timestamp: string;
  level: ClientLogLevel;
  layer: "client";
  service: "allaboutit-client";
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userId?: string;
  message: string;
  error?: ClientStructuredLogError;
}

export const REQUEST_ID_HEADER = "x-request-id";
export const REQUEST_ID_HEADER_CANONICAL = "X-Request-Id";

const SENSITIVE_KEYS = new Set([
  "authorization",
  "cookie",
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "githubaccesstokenencrypted",
  "google_service_account_json_base64",
]);

export function resolveRequestId(headers: Headers): string {
  const existing = headers.get(REQUEST_ID_HEADER)?.trim();
  if (existing && existing.length > 0 && existing.length <= 128) {
    return existing;
  }
  return globalThis.crypto.randomUUID();
}

export function sanitizeLogMeta(
  value: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!value) {
    return undefined;
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      sanitized[key] = sanitizeLogMeta(entry as Record<string, unknown>);
    } else {
      sanitized[key] = entry;
    }
  }
  return sanitized;
}

export type ClientLogInput = Omit<
  ClientStructuredLogEntry,
  "timestamp" | "level" | "layer" | "service"
> & {
  meta?: Record<string, unknown>;
};

function emitLog(level: ClientLogLevel, input: ClientLogInput): ClientStructuredLogEntry {
  const entry: ClientStructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    layer: "client",
    service: "allaboutit-client",
    requestId: input.requestId,
    method: input.method,
    path: input.path,
    statusCode: input.statusCode,
    durationMs: Math.round(input.durationMs * 100) / 100,
    ...(input.userId ? { userId: input.userId } : {}),
    message: input.message,
    ...(input.error ? { error: input.error } : {}),
  };

  const payload = input.meta
    ? { ...entry, meta: sanitizeLogMeta(input.meta) }
    : entry;
  const serialized = JSON.stringify(payload);

  if (level === "error" || level === "fatal") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }

  return entry;
}

export const clientLogger = {
  info: (input: ClientLogInput): ClientStructuredLogEntry => emitLog("info", input),
  warn: (input: ClientLogInput): ClientStructuredLogEntry => emitLog("warn", input),
  error: (input: ClientLogInput): ClientStructuredLogEntry => emitLog("error", input),
  debug: (input: ClientLogInput): ClientStructuredLogEntry => emitLog("debug", input),
};
