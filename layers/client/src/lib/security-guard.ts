const LOOP_REDIRECT_PATHS = [
  "/auth/callback",
  "/401",
  "/403",
  "/429",
  "/500",
] as const;

export const CSRF_COOKIE_NAME = "allaboutit_csrf";
export const CSRF_HEADER_NAME = "X-CSRF-Token";
export const REQUESTED_WITH_HEADER = "X-Requested-With";
export const MUTATING_HTTP_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback = "/"
): string {
  const safeFallback =
    fallback.startsWith("/") && !fallback.startsWith("//") && !fallback.includes("\\")
      ? fallback
      : "/";

  if (!rawPath) return safeFallback;
  const trimmed = rawPath.trim();

  if (
    trimmed.length === 0 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    hasControlCharacters(trimmed)
  ) {
    return safeFallback;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("/http:") || lower.startsWith("/https:") || lower.includes("javascript:") || lower.includes("data:")) {
    return safeFallback;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return safeFallback;
    }
    const isLoopPath = LOOP_REDIRECT_PATHS.some(
      (loopPath) =>
        parsed.pathname === loopPath ||
        parsed.pathname.startsWith(`${loopPath}/`)
    );
    if (isLoopPath) {
      return safeFallback;
    }
    return trimmed;
  } catch {
    return safeFallback;
  }
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "/": "&#x2F;",
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function isSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || hasControlCharacters(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function readCookieValue(name: string): string | null {
  if (typeof document === "undefined" || typeof document.cookie !== "string") {
    return null;
  }
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const value = trimmed.slice(prefix.length).trim();
      return value.length > 0 ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

function generateCsrfToken(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function shouldUseSecureCookie(): boolean {
  if (typeof window !== "undefined" && window.location?.protocol === "https:") {
    return true;
  }
  return process.env.NODE_ENV === "production";
}

export function ensureCsrfToken(): string {
  const existing = readCookieValue(CSRF_COOKIE_NAME);
  if (existing) {
    return existing;
  }
  const token = generateCsrfToken();
  if (typeof document !== "undefined") {
    const secureAttr = shouldUseSecureCookie() ? "; Secure" : "";
    document.cookie = `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; SameSite=Lax${secureAttr}`;
  }
  return token;
}

export function clearCsrfCookie(): void {
  if (typeof document !== "undefined") {
    const secureAttr = shouldUseSecureCookie() ? "; Secure" : "";
    document.cookie = `${CSRF_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
  }
}
