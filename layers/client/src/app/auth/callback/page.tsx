"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { AuthTokensResponse } from "@/types/auth";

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

      try {
        if (accessToken && refreshToken) {
          await setSessionFromTokens({ accessToken, refreshToken });
          if (active) router.replace("/");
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
          if (active) router.replace("/");
          return;
        }

        if (active) {
          setErrorMessage("Thiếu thông tin xác thực từ GitHub OAuth callback.");
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Không thể hoàn tất đăng nhập GitHub."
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <ShieldAlert className="h-8 w-8 text-red-500" />
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Xác thực thất bại
        </h1>
        <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-400">
          {errorMessage}
        </p>
        <button
          type="button"
          onClick={() => router.replace("/")}
          className="mt-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Quay về trang chủ
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
      <Loader2 className="h-6 w-6 animate-spin" />
      <span>Đang hoàn tất phiên đăng nhập...</span>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-zinc-500">
          Đang tải...
        </div>
      }
    >
      <AuthCallbackHandler />
    </Suspense>
  );
}
