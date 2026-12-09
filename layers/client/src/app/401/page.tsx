"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthSignInPanel } from "@/components/auth/auth-modal";
import { MinimalShell } from "@/components/layout/minimal-shell";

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
      statusCode="401"
      title="Yêu cầu đăng nhập"
      description="Phiên làm việc đã hết hạn hoặc trang này yêu cầu tài khoản thành viên. Đăng nhập để tiếp tục."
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
        <MinimalShell statusCode="401" title="Yêu cầu đăng nhập">
          <div className="h-32 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <UnauthorizedContent />
    </Suspense>
  );
}
