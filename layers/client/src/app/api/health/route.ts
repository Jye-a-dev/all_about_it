import { NextResponse, type NextRequest } from "next/server";
import {
  clientLogger,
  REQUEST_ID_HEADER_CANONICAL,
  resolveRequestId,
} from "@/lib/logger";

interface HealthCheckDetail {
  status: "up" | "down";
  latencyMs?: number;
  detail?: string;
}

interface ClientHealthResponse {
  status: "ok" | "degraded" | "error";
  layer: "client";
  service: "allaboutit-client";
  timestamp: string;
  uptimeSec: number;
  checks: {
    self: HealthCheckDetail;
    server?: HealthCheckDetail;
  };
}

export async function GET(request: NextRequest): Promise<NextResponse<ClientHealthResponse>> {
  const start = performance.now();
  const requestId = resolveRequestId(request.headers);
  const isDeepCheck = request.nextUrl.searchParams.get("deep") === "1";

  const checks: ClientHealthResponse["checks"] = {
    self: { status: "up", latencyMs: 0 },
  };
  let overallStatus: ClientHealthResponse["status"] = "ok";
  let httpStatus = 200;

  if (isDeepCheck) {
    const serverInternalUrl = process.env.SERVER_INTERNAL_URL?.trim();
    const upstreamStart = performance.now();
    if (!serverInternalUrl) {
      checks.server = {
        status: "down",
        latencyMs: 0,
        detail: "SERVER_INTERNAL_URL is not configured",
      };
      overallStatus = "degraded";
      httpStatus = 503;
    } else {
      try {
        const upstream = await fetch(`${serverInternalUrl.replace(/\/+$/, "")}/api/health`, {
          cache: "no-store",
          headers: {
            [REQUEST_ID_HEADER_CANONICAL]: requestId,
          },
          signal: AbortSignal.timeout(2500),
        });
        const latencyMs = Math.round((performance.now() - upstreamStart) * 100) / 100;
        if (upstream.ok) {
          checks.server = { status: "up", latencyMs };
        } else {
          checks.server = {
            status: "down",
            latencyMs,
            detail: `Upstream returned HTTP ${upstream.status}`,
          };
          overallStatus = "degraded";
          httpStatus = 503;
        }
      } catch (error) {
        const latencyMs = Math.round((performance.now() - upstreamStart) * 100) / 100;
        checks.server = {
          status: "down",
          latencyMs,
          detail: error instanceof Error ? error.message : "Upstream unreachable",
        };
        overallStatus = "degraded";
        httpStatus = 503;
      }
    }
  }

  const body: ClientHealthResponse = {
    status: overallStatus,
    layer: "client",
    service: "allaboutit-client",
    timestamp: new Date().toISOString(),
    uptimeSec: Math.floor(process.uptime()),
    checks,
  };

  const durationMs = Math.round((performance.now() - start) * 100) / 100;
  const logInput = {
    requestId,
    method: request.method,
    path: request.nextUrl.pathname,
    statusCode: httpStatus,
    durationMs,
    message: `Client healthcheck ${overallStatus}`,
  };
  if (httpStatus >= 500) {
    clientLogger.warn(logInput);
  } else {
    clientLogger.info(logInput);
  }

  const response = NextResponse.json(body, { status: httpStatus });
  response.headers.set(REQUEST_ID_HEADER_CANONICAL, requestId);
  return response;
}
