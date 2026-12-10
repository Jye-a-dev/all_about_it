"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthSignInPanel } from "@/components/auth/auth-modal";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { ERROR_PAGES_COPY } from "@/constants/copy";

function sanitizeRedirect(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}

function UnauthorizedContent() {
  const searchParams = useSearchParams();
  const redirectPath = sanitizeRedirect(searchParams.get("redirect"));

  return (
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e401.statusCode}
      title={ERROR_PAGES_COPY.e401.title}
      description={ERROR_PAGES_COPY.e401.description}
      maxWidthClass="max-w-lg"
    >
      <AuthSignInPanel redirectPath={redirectPath} compact />
    </MinimalShell>
  );
}

export default function UnauthorizedPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell
          statusCode={ERROR_PAGES_COPY.e401.statusCode}
          title={ERROR_PAGES_COPY.e401.title}
        >
          <div className="h-32 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <UnauthorizedContent />
    </Suspense>
  );
}
