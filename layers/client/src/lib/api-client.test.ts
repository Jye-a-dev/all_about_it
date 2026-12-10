import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from "./api-client";

describe("apiFetch", () => {
  beforeEach(() => {
    clearStoredTokens();
    vi.restoreAllMocks();
  });

  it("unwraps { success, data } envelope and attaches Bearer token", async () => {
    setStoredTokens({
      accessToken: "acc-1",
      refreshToken: "ref-1",
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: "user-1", role: "MEMBER" },
          message: "Success",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiFetch<{ id: string; role: string }>("/api/v1/auth/me");

    expect(res.success).toBe(true);
    expect(res.data).toEqual({ id: "user-1", role: "MEMBER" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/me");
    expect((init.headers as Headers).get("Authorization")).toBe("Bearer acc-1");
  });

  it("refreshes token once on 401 and retries original request", async () => {
    setStoredTokens({
      accessToken: "expired-acc",
      refreshToken: "valid-ref",
    });

    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      callCount += 1;
      if (url === "/api/v1/auth/refresh") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: "new-acc",
              refreshToken: "new-ref",
              tokenType: "Bearer",
              expiresIn: "7d",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            success: false,
            statusCode: 401,
            message: "Unauthorized",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: { ok: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch<{ ok: boolean }>("/api/v1/presets");

    expect(result.data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getStoredTokens()).toEqual({
      accessToken: "new-acc",
      refreshToken: "new-ref",
    });
  });

  it("deduplicates concurrent refresh calls when multiple requests return 401", async () => {
    setStoredTokens({
      accessToken: "expired-acc",
      refreshToken: "valid-ref",
    });

    let refreshCalls = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/v1/auth/refresh") {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: "fresh-acc",
              refreshToken: "fresh-ref",
              tokenType: "Bearer",
              expiresIn: "7d",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      const authHeader = (init?.headers as Headers).get("Authorization");
      if (authHeader === "Bearer expired-acc") {
        return new Response(
          JSON.stringify({ success: false, statusCode: 401, message: "Expired" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, data: { path: url } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const [r1, r2] = await Promise.all([
      apiFetch<{ path: string }>("/api/v1/presets"),
      apiFetch<{ path: string }>("/api/v1/auth/me"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(r1.data.path).toBe("/api/v1/presets");
    expect(r2.data.path).toBe("/api/v1/auth/me");
  });

  it("rejects absolute URLs to prevent hardcoded host/port leaks", async () => {
    await expect(
      apiFetch("https://example.com/api/v1/auth/me")
    ).rejects.toBeInstanceOf(ApiError);
  });
});
