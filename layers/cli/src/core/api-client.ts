import {
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
  type AuthSession,
} from './auth-store.js';

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  message?: string;
  timestamp?: string;
}

export interface ApiErrorEnvelope {
  success: false;
  statusCode?: number;
  error?: string;
  message?: string | string[];
}

export interface RefreshTokenPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn?: string;
  user: {
    id: string;
    username: string;
    role: string;
  };
}

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code?: string;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  requiresAuth?: boolean;
}

export interface ApiClientOptions {
  apiUrl: string;
  homeDir: string;
  fetchImpl?: typeof fetch;
}

export function computeExpiresAt(expiresIn?: string): string {
  const defaultMs = 7 * 24 * 60 * 60 * 1000;
  if (!expiresIn) {
    return new Date(Date.now() + defaultMs).toISOString();
  }
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) {
    return new Date(Date.now() + defaultMs).toISOString();
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multiplier =
    unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return new Date(Date.now() + value * multiplier).toISOString();
}

function formatErrorMessage(body: unknown, fallbackStatus: number): { message: string; code?: string } {
  if (typeof body !== 'object' || body === null) {
    return { message: `Request failed with HTTP ${fallbackStatus}` };
  }
  const errObj = body as ApiErrorEnvelope;
  const rawMessage = errObj.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.join('; ')
    : typeof rawMessage === 'string' && rawMessage.length > 0
      ? rawMessage
      : `Request failed with HTTP ${fallbackStatus}`;
  return { message, code: errObj.error };
}

function unwrapData<T>(body: unknown): T {
  if (typeof body === 'object' && body !== null && 'success' in body) {
    const envelope = body as ApiSuccessEnvelope<T>;
    if (envelope.success === true && 'data' in envelope) {
      return envelope.data;
    }
  }
  return body as T;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly homeDir: string;
  private readonly fetchFn: typeof fetch;
  private refreshInFlight: Promise<AuthSession> | null = null;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.apiUrl.replace(/\/+$/, '');
    this.homeDir = options.homeDir;
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;
    const session = await readAuthSession(this.homeDir);

    if (options.requiresAuth && !session) {
      throw new ApiClientError('Authentication required. Please run `allaboutit login`.', 401);
    }

    const response = await this.sendRequest(url, options, session?.accessToken);

    if (response.status === 401 && session && normalizedPath !== '/api/v1/auth/refresh') {
      const refreshedSession = await this.refreshAccessTokenSingleFlight(session);
      const retryResponse = await this.sendRequest(url, options, refreshedSession.accessToken);
      return this.parseResponse<T>(retryResponse);
    }

    return this.parseResponse<T>(response);
  }

  get<T>(path: string, options: Omit<ApiRequestOptions, 'method'> = {}): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
  ): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  private async sendRequest(
    url: string,
    options: ApiRequestOptions,
    accessToken?: string,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    };

    if (accessToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const { requiresAuth: _requiresAuth, headers: _ignoredHeaders, ...fetchInit } = options;
    return this.fetchFn(url, {
      ...fetchInit,
      headers,
    });
  }

  private async parseResponse<T>(response: Response): Promise<T> {
    const text = await response.text();
    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const { message, code } = formatErrorMessage(parsed, response.status);
      throw new ApiClientError(message, response.status, code);
    }

    return unwrapData<T>(parsed);
  }

  private async refreshAccessTokenSingleFlight(currentSession: AuthSession): Promise<AuthSession> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async () => {
      try {
        const refreshUrl = `${this.baseUrl}/api/v1/auth/refresh`;
        const res = await this.fetchFn(refreshUrl, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ refreshToken: currentSession.refreshToken }),
        });

        if (!res.ok) {
          await clearAuthSession(this.homeDir);
          throw new ApiClientError(
            'Session expired. Please run `allaboutit login` to authenticate again.',
            401,
            'SESSION_EXPIRED',
          );
        }

        const raw: unknown = await res.json();
        const payload = unwrapData<RefreshTokenPayload>(raw);
        const updatedSession: AuthSession = {
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          expiresAt: computeExpiresAt(payload.expiresIn),
          user: {
            id: payload.user.id,
            username: payload.user.username,
            role: payload.user.role,
          },
        };

        await writeAuthSession(updatedSession, this.homeDir);
        return updatedSession;
      } catch (err: unknown) {
        if (err instanceof ApiClientError) {
          throw err;
        }
        await clearAuthSession(this.homeDir);
        throw new ApiClientError(
          'Unable to refresh session. Please run `allaboutit login`.',
          401,
          'REFRESH_FAILED',
        );
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }
}
