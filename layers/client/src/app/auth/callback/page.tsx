"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { AuthTokensResponse } from "@/types/auth";

function sanitizeCallbackRedirect(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}

function AuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionFromTokens } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      const accessToken = searchParams.get("accessToken");
      const refreshToken = searchParams.get("refreshToken");
      const code = searchParams.get("code");
      const state = searchParams.get("state");
      const redirectTo = sanitizeCallbackRedirect(searchParams.get("redirect"));

      try {
        if (accessToken && refreshToken) {
          await setSessionFromTokens({ accessToken, refreshToken });
          if (active) router.replace(redirectTo);
          return;
        }

        if (code && state) {
          const query = new URLSearchParams({ code, state }).toString();
          const response = await apiFetch<AuthTokensResponse>(
            `/api/v1/auth/github/callback?${query}`,
            { method: "GET" }
          );
          await setSessionFromTokens({
            accessToken: response.data.accessToken,
            refreshToken: response.data.refreshToken,
          });
          if (active) router.replace(redirectTo);
          return;
        }

        if (active) {
          setErrorMessage("Thiếu thông tin xác thực từ OAuth callback.");
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Không thể hoàn tất phiên đăng nhập."
          );
        }
      }
    }

    void completeAuth();

    return () => {
      active = false;
    };
  }, [searchParams, setSessionFromTokens, router]);

  if (errorMessage) {
    return (
      <MinimalShell
        statusCode="401"
        title="Xác thực không thành công"
        description={errorMessage}
      >
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <Link href="/" className="w-full">
            <Button className="min-h-[44px] w-full">Quay về Trang chủ</Button>
          </Link>
        </div>
      </MinimalShell>
    );
  }

  return (
    <MinimalShell
      title="Đang hoàn tất đăng nhập"
      description="Hệ thống đang thiết lập phiên làm việc và chuyển hướng."
    >
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400"
      >
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Đang xác thực token...</span>
      </div>
    </MinimalShell>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell title="Đang tải phiên xác thực">
          <div className="flex items-center gap-3 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Đang khởi tạo...</span>
          </div>
        </MinimalShell>
      }
    >
      <AuthCallbackHandler />
    </Suspense>
  );
}
