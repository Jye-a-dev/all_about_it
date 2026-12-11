"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { sanitizeRedirectPath } from "@/lib/redirect";

function LoginContent() {
  const searchParams = useSearchParams();
  const redirectPath = sanitizeRedirectPath(searchParams.get("redirect"), "/");

  return (
    <MinimalShell
      title="Đăng nhập vào AllAboutIT"
      description="Truy cập không gian kiến trúc cá nhân, lưu cấu hình Preset và xuất dự án qua CLI."
      maxWidthClass="max-w-lg"
    >
      <AuthForm mode="login" redirectPath={redirectPath} />
    </MinimalShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell title="Đăng nhập vào AllAboutIT" maxWidthClass="max-w-lg">
          <div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
