"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn, ShieldAlert } from "lucide-react";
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
  const { setSessionFromTokens, openAuthModal } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      const accessToken = searchParams.get("accessToken");
      const refreshToken = searchParams.get("refreshToken");
      const code = searchParams.get("code");
      const state = searchParams.get("state");
      const provider = searchParams.get("provider");
      const redirectTo = sanitizeCallbackRedirect(searchParams.get("redirect"));

      try {
        if (accessToken && refreshToken) {
          await setSessionFromTokens({ accessToken, refreshToken });
          if (active) router.replace(redirectTo);
          return;
        }

        if (code && state) {
          const query = new URLSearchParams({ code, state }).toString();
          const callbackEndpoint =
            provider === "google"
              ? `/api/v1/auth/google/callback?${query}`
              : `/api/v1/auth/github/callback?${query}`;
          const response = await apiFetch<AuthTokensResponse>(callbackEndpoint, {
            method: "GET",
          });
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
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Phiên đăng nhập chưa được thiết lập.</span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              type="button"
              onClick={() => openAuthModal("/")}
              className="min-h-11 flex-1 gap-2"
            >
              <LogIn className="h-4 w-4" />
              <span>Thử đăng nhập lại</span>
            </Button>
            <Link href="/" className="flex-1">
              <Button variant="outline" className="min-h-11 w-full">
                Về Trang chủ
              </Button>
            </Link>
          </div>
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
