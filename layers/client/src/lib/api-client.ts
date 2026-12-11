import { env } from "@/config/env";
import {
  clearCsrfCookie,
  CSRF_HEADER_NAME,
  ensureCsrfToken,
  MUTATING_HTTP_METHODS,
  REQUESTED_WITH_HEADER,
} from "@/lib/security-guard";
import type { AuthTokenPair, AuthTokensResponse } from "@/types/auth";

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string | string[];
  statusCode?: number;
  error?: string;
  timestamp?: string;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly data?: unknown;
  public readonly retryAfter?: number;

  constructor(
    message: string,
    statusCode: number,
    data?: unknown,
    retryAfter?: number
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.data = data;
    this.retryAfter = retryAfter;
  }
}

const ACCESS_TOKEN_KEY = "allaboutit_access_token";
const REFRESH_TOKEN_KEY = "allaboutit_refresh_token";

let memoryTokens: AuthTokenPair | null = null;
let refreshLock: Promise<AuthTokenPair | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function getBrowserStorage(): Storage | null {
  if (
    typeof window !== "undefined" &&
    window.localStorage &&
    typeof window.localStorage.getItem === "function"
  ) {
    return window.localStorage;
  }
  return null;
}

export function getStoredTokens(): AuthTokenPair | null {
  const storage = getBrowserStorage();
  if (!storage) {
    return memoryTokens;
  }
  const accessToken = storage.getItem(ACCESS_TOKEN_KEY);
  const refreshToken = storage.getItem(REFRESH_TOKEN_KEY);
  if (!accessToken || !refreshToken) {
    return memoryTokens;
  }
  return { accessToken, refreshToken };
}

export function setStoredTokens(tokens: AuthTokenPair): void {
  memoryTokens = tokens;
  const storage = getBrowserStorage();
  if (storage) {
    storage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    storage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  }
}

export function clearStoredTokens(): void {
  memoryTokens = null;
  const storage = getBrowserStorage();
  if (storage) {
    storage.removeItem(ACCESS_TOKEN_KEY);
    storage.removeItem(REFRESH_TOKEN_KEY);
  }
  clearCsrfCookie();
}

function resolveApiPath(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    throw new ApiError(
      "apiFetch only accepts relative /api paths; absolute URLs are forbidden.",
      400
    );
  }
  const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  if (path.startsWith("/api/") || path === "/api") {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

function extractErrorMessage(
  payload: unknown,
  fallbackStatus: number
): string {
  if (payload && typeof payload === "object") {
    if ("message" in payload) {
      const msg = (payload as { message?: unknown }).message;
      if (typeof msg === "string" && msg.length > 0) return msg;
      if (Array.isArray(msg) && msg.length > 0) return msg.join(", ");
    }
    if ("error" in payload) {
      const errField = (payload as { error?: unknown }).error;
      if (typeof errField === "string" && errField.length > 0) return errField;
      if (
        errField &&
        typeof errField === "object" &&
        "message" in errField &&
        typeof (errField as { message?: unknown }).message === "string"
      ) {
        return (errField as { message: string }).message;
      }
    }
  }
  return `Request failed with status ${fallbackStatus}`;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function performRefresh(): Promise<AuthTokenPair | null> {
  if (refreshLock) {
    return refreshLock;
  }

  refreshLock = (async () => {
    const tokens = getStoredTokens();
    if (!tokens?.refreshToken) {
      return null;
    }

    try {
      const csrfToken = ensureCsrfToken();
      const response = await fetch(resolveApiPath("/api/v1/auth/refresh"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [REQUESTED_WITH_HEADER]: "XMLHttpRequest",
          [CSRF_HEADER_NAME]: csrfToken,
        },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
        credentials: "include",
      });

      if (!response.ok) {
        clearStoredTokens();
        return null;
      }

      const payload = (await parseJsonSafe(
        response
      )) as ApiEnvelope<AuthTokensResponse> | null;
      if (!payload?.success || !payload.data?.accessToken || !payload.data?.refreshToken) {
        clearStoredTokens();
        return null;
      }

      const nextPair: AuthTokenPair = {
        accessToken: payload.data.accessToken,
        refreshToken: payload.data.refreshToken,
      };
      setStoredTokens(nextPair);
      return nextPair;
    } catch {
      clearStoredTokens();
      return null;
    } finally {
      refreshLock = null;
    }
  })();

  return refreshLock;
}

async function executeFetch<T>(
  url: string,
  options: RequestInit,
  canRetry: boolean
): Promise<ApiEnvelope<T>> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (MUTATING_HTTP_METHODS.has(method)) {
    if (!headers.has(REQUESTED_WITH_HEADER)) {
      headers.set(REQUESTED_WITH_HEADER, "XMLHttpRequest");
    }
    if (!headers.has(CSRF_HEADER_NAME)) {
      headers.set(CSRF_HEADER_NAME, ensureCsrfToken());
    }
  }

  const stored = getStoredTokens();
  if (stored?.accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${stored.accessToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: options.credentials ?? "include",
  });

  const isRefreshEndpoint = url.endsWith("/api/v1/auth/refresh");

  if (response.status === 401 && canRetry && !isRefreshEndpoint) {
    const existingTokens = getStoredTokens();
    if (existingTokens?.refreshToken) {
      const refreshed = await performRefresh();
      if (refreshed?.accessToken) {
        const retryHeaders = new Headers(options.headers);
        if (
          !retryHeaders.has("Content-Type") &&
          !(options.body instanceof FormData)
        ) {
          retryHeaders.set("Content-Type", "application/json");
        }
        retryHeaders.set("Authorization", `Bearer ${refreshed.accessToken}`);
        return executeFetch<T>(
          url,
          { ...options, headers: retryHeaders },
          false
        );
      }
    }
    clearStoredTokens();
    unauthorizedHandler?.();
  }

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    const message = extractErrorMessage(payload, response.status);
    let retryAfter: number | undefined;
    if (response.status === 429) {
      const headerVal = response.headers.get("retry-after");
      if (headerVal) {
        const parsed = Number(headerVal);
        if (Number.isFinite(parsed) && parsed > 0) {
          retryAfter = parsed;
        }
      }
    }
    throw new ApiError(message, response.status, payload, retryAfter);
  }

  if (
    payload &&
    typeof payload === "object" &&
    "success" in payload &&
    (payload as ApiEnvelope<T>).success === false
  ) {
    const envelope = payload as ApiEnvelope<T>;
    throw new ApiError(
      extractErrorMessage(envelope, envelope.statusCode ?? 400),
      envelope.statusCode ?? 400,
      envelope
    );
  }

  return payload as ApiEnvelope<T>;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiEnvelope<T>> {
  const url = resolveApiPath(path);
  return executeFetch<T>(url, options, true);
}
