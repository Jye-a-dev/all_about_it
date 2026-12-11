import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_HEADER_CANONICAL = 'X-Request-Id';

const ENCRYPTED_GITHUB_TOKEN_FIELD = ['githubAccessToken', 'Encrypted'].join('');

export const SERVER_LOG_REDACT_PATHS: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.body.password',
  'req.body.token',
  'req.body.accessToken',
  'req.body.refreshToken',
  'req.body.googleDriveAccessToken',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'googleDriveAccessToken',
  'GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
  ENCRYPTED_GITHUB_TOKEN_FIELD,
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.googleDriveAccessToken',
  '*.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64',
  `*.${ENCRYPTED_GITHUB_TOKEN_FIELD}`,
];

export function resolveRequestId(
  headers?: Record<string, string | string[] | undefined>,
): string {
  const raw = headers?.[REQUEST_ID_HEADER];
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (trimmed.length > 0 && trimmed.length <= 128) {
      return trimmed;
    }
  }
  return randomUUID();
}

interface AuthenticatedRequestLike extends IncomingMessage {
  user?: { id?: string };
}

export function buildPinoHttpOptions(level: string) {
  return {
    level,
    base: {
      layer: 'server',
      service: 'allaboutit-server',
    },
    timestamp: (): string => `,"timestamp":"${new Date().toISOString()}"`,
    formatters: {
      level: (label: string): { level: string } => ({ level: label }),
    },
    customAttributeKeys: {
      req: 'req',
      res: 'res',
      err: 'error',
      responseTime: 'durationMs',
    },
    redact: {
      paths: SERVER_LOG_REDACT_PATHS,
      censor: '[REDACTED]',
    },
    genReqId: (req: IncomingMessage, res: ServerResponse): string => {
      const requestId = resolveRequestId(req.headers);
      if (!res.headersSent) {
        res.setHeader(REQUEST_ID_HEADER_CANONICAL, requestId);
      }
      return requestId;
    },
    customProps: (req: IncomingMessage, res: ServerResponse): Record<string, unknown> => {
      const authReq = req as AuthenticatedRequestLike;
      return {
        layer: 'server',
        service: 'allaboutit-server',
        requestId: typeof authReq.id === 'string' ? authReq.id : resolveRequestId(req.headers),
        method: req.method ?? 'UNKNOWN',
        path: req.url ?? '/',
        statusCode: res.statusCode,
        ...(authReq.user?.id ? { userId: authReq.user.id } : {}),
      };
    },
  };
}
