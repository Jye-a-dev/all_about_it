import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clientLogger, sanitizeLogMeta } from "@/lib/logger";
import { proxy } from "@/proxy";
import { GET } from "./route";

describe("Client Observability (Health, Middleware & Structured Logger)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("GET /api/health returns standardized ok JSON and propagates X-Request-Id", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const req = new NextRequest("http://localhost:5000/api/health", {
      headers: { "x-request-id": "client-trace-001" },
    });

    const res = await GET(req);
    const body = (await res.json()) as {
      status: string;
      layer: string;
      service: string;
      uptimeSec: number;
      checks: { self: { status: string } };
    };

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Request-Id")).toBe("client-trace-001");
    expect(body.status).toBe("ok");
    expect(body.layer).toBe("client");
    expect(body.service).toBe("allaboutit-client");
    expect(typeof body.uptimeSec).toBe("number");
    expect(body.checks.self.status).toBe("up");
  });

  it("GET /api/health?deep=1 returns 503 degraded when upstream server is unreachable", async () => {
    vi.stubEnv("SERVER_INTERNAL_URL", "http://server:3000");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const req = new NextRequest("http://localhost:5000/api/health?deep=1");
    const res = await GET(req);
    const body = (await res.json()) as {
      status: string;
      checks: { server?: { status: string } };
    };

    expect(res.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.checks.server?.status).toBe("down");
    expect(res.headers.get("X-Request-Id")).toBeTruthy();
  });

  it("proxy attaches X-Request-Id when missing and preserves existing header", () => {
    const reqWithoutId = new NextRequest("http://localhost:5000/");
    const res1 = proxy(reqWithoutId);
    const generated = res1.headers.get("X-Request-Id");
    expect(generated).toBeTruthy();

    const reqWithId = new NextRequest("http://localhost:5000/presets", {
      headers: { "x-request-id": "edge-uuid-999" },
    });
    const res2 = proxy(reqWithId);
    expect(res2.headers.get("X-Request-Id")).toBe("edge-uuid-999");
  });

  it("clientLogger emits structured JSON and redacts sensitive fields", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const redacted = sanitizeLogMeta({
      authorization: "Bearer secret",
      accessToken: "tok-123",
      safeField: "visible",
    });
    expect(redacted).toEqual({
      authorization: "[REDACTED]",
      accessToken: "[REDACTED]",
      safeField: "visible",
    });

    const entry = clientLogger.info({
      requestId: "req-log-1",
      method: "GET",
      path: "/api/health",
      statusCode: 200,
      durationMs: 4.5,
      message: "Health OK",
    });

    expect(entry.layer).toBe("client");
    expect(entry.service).toBe("allaboutit-client");
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const loggedJson = JSON.parse(String(infoSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(loggedJson.requestId).toBe("req-log-1");
  });
});
