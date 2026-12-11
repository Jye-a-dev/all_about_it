"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { sanitizeRedirectPath } from "@/lib/redirect";

function RegisterContent() {
  const searchParams = useSearchParams();
  const redirectPath = sanitizeRedirectPath(searchParams.get("redirect"), "/");

  return (
    <MinimalShell
      title="Tạo tài khoản AllAboutIT mới"
      description="Lưu cấu hình kiến trúc Preset cá nhân, đồng bộ môi trường qua CLI và xuất dự án sang GitHub hoặc Google Drive."
      maxWidthClass="max-w-lg"
    >
      <AuthForm mode="register" redirectPath={redirectPath} />
    </MinimalShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell
          title="Tạo tài khoản AllAboutIT mới"
          maxWidthClass="max-w-lg"
        >
          <div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
