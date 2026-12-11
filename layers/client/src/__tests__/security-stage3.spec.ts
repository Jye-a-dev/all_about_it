import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { apiFetch, clearStoredTokens, setStoredTokens } from "@/lib/api-client";
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  escapeHtml,
  isSafeExternalUrl,
  REQUESTED_WITH_HEADER,
  sanitizeRedirectPath,
} from "@/lib/security-guard";
import { proxy } from "@/proxy";

describe("Security Stage 3 — Web CSP, XSS/Open-Redirect & CSRF Guard", () => {
  beforeEach(() => {
    clearStoredTokens();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("blocks Open Redirect and XSS payloads while preserving safe internal paths", () => {
    expect(sanitizeRedirectPath("//evil.com")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.com/phish")).toBe("/");
    expect(sanitizeRedirectPath("http://evil.com")).toBe("/");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeRedirectPath("data:text/html,<script>alert(1)</script>")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/presets\r\nSet-Cookie: evil=1")).toBe("/");
    expect(sanitizeRedirectPath("/auth/callback?code=123")).toBe("/");
    expect(sanitizeRedirectPath("/401?redirect=/presets")).toBe("/");

    expect(sanitizeRedirectPath("/user/presets?tab=1")).toBe("/user/presets?tab=1");
    expect(sanitizeRedirectPath("/calculator?stack=nextjs")).toBe("/calculator?stack=nextjs");

    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;"
    );
    expect(isSafeExternalUrl("https://github.com/allaboutit")).toBe(true);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
  });

  it("configures strict security headers and disables source maps / X-Powered-By in next.config.ts and proxy.ts", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.productionBrowserSourceMaps).toBe(false);

    const headerRules = await nextConfig.headers?.();
    expect(headerRules).toBeDefined();
    const rootRule = headerRules?.find((r) => r.source === "/(.*)");
    expect(rootRule).toBeDefined();

    const headerMap = new Map(rootRule?.headers.map((h) => [h.key, h.value]));
    expect(headerMap.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(headerMap.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headerMap.get("Content-Security-Policy")).toContain("object-src 'none'");
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("Permissions-Policy")).toContain("camera=()");

    const req = new NextRequest("http://localhost:5000/calculator");
    const res = proxy(req);
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Permissions-Policy")).toContain("geolocation=()");
  });

  it("attaches anti-CSRF headers on mutating requests and clears session/CSRF state on logout", async () => {
    setStoredTokens({
      accessToken: "secret-access-token",
      refreshToken: "secret-refresh-token",
    });

    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: "preset-1" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch<{ id: string }>("/api/v1/presets", {
      method: "POST",
      body: JSON.stringify({ name: "My Stack" }),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(headers.get(REQUESTED_WITH_HEADER)).toBe("XMLHttpRequest");
    expect(headers.get(CSRF_HEADER_NAME)).toBeTruthy();
    expect(document.cookie).toContain(`${CSRF_COOKIE_NAME}=`);
    expect(consoleSpy).not.toHaveBeenCalled();

    clearStoredTokens();
    expect(document.cookie).not.toContain(`${CSRF_COOKIE_NAME}=${headers.get(CSRF_HEADER_NAME)}`);
  });
});
