import { NextResponse } from "next/server";

export async function GET() {
  const serverInternalUrl = process.env.SERVER_INTERNAL_URL;

  if (serverInternalUrl) {
    try {
      const upstream = await fetch(`${serverInternalUrl}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (upstream.ok) {
        const body = (await upstream.json()) as unknown;
        return NextResponse.json(body, { status: upstream.status });
      }
    } catch {
      // Fallback to local client health envelope when Core API is offline
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      status: "degraded",
      uptime: Math.floor(process.uptime()),
      environment: process.env.NODE_ENV ?? "development",
      timestamp: new Date().toISOString(),
      services: {
        database: "down",
        redis: "down",
      },
    },
    message: "Client online; Core API upstream unreachable",
    timestamp: new Date().toISOString(),
  });
}
