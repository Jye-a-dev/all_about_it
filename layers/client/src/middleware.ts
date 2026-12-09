import { NextResponse, type NextRequest } from "next/server";
import {
  REQUEST_ID_HEADER,
  REQUEST_ID_HEADER_CANONICAL,
  resolveRequestId,
} from "@/lib/logger";

export function middleware(request: NextRequest): NextResponse {
  const requestId = resolveRequestId(request.headers);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set(REQUEST_ID_HEADER_CANONICAL, requestId);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
