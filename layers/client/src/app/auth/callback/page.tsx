"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn, ShieldAlert } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { sanitizeRedirectPath } from "@/lib/security-guard";
import { useAuth } from "@/providers/auth-provider";
import type { AuthTokensResponse } from "@/types/auth";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Bạn đã hủy phiên đăng nhập.",
  invalid_state: "Phiên xác thực đã hết hạn, vui lòng thử lại.",
  oauth_not_configured: "Nhà cung cấp đăng nhập chưa được cấu hình.",
  invalid_callback_params: "Thiếu thông tin xác thực từ OAuth callback.",
  missing_oauth_params: "Thiếu thông tin xác thực từ OAuth callback.",
  oauth_provider_error: "Không thể hoàn tất xác thực tài khoản.",
  oauth_callback_failed: "Không thể hoàn tất xác thực tài khoản.",
};

function resolveOAuthErrorMessage(errorCode: string): string {
  return (
    OAUTH_ERROR_MESSAGES[errorCode] ?? "Không thể hoàn tất xác thực tài khoản."
  );
}

function AuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionFromTokens } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryRedirect, setRetryRedirect] = useState<string>("/");

  const routerRef = useRef(router);
  const setSessionRef = useRef(setSessionFromTokens);
  const hasProcessedRef = useRef(false);
  const isMountedRef = useRef(false);

  useEffect(() => {
    routerRef.current = router;
    setSessionRef.current = setSessionFromTokens;
  }, [router, setSessionFromTokens]);

  useEffect(() => {
    isMountedRef.current = true;
    if (hasProcessedRef.current) {
      return () => {
        isMountedRef.current = false;
      };
    }
    hasProcessedRef.current = true;

    async function completeAuth() {
      const hashRaw =
        typeof window !== "undefined"
          ? window.location.hash.replace(/^#/, "")
          : "";
      const hashParams = new URLSearchParams(hashRaw);

      const accessToken =
        hashParams.get("accessToken") ?? searchParams.get("accessToken");
      const refreshToken =
        hashParams.get("refreshToken") ?? searchParams.get("refreshToken");
      const error = hashParams.get("error") ?? searchParams.get("error");
      const code = searchParams.get("code");
      const state = searchParams.get("state");
      const provider =
        hashParams.get("provider") ?? searchParams.get("provider");
      const rawRedirect =
        hashParams.get("redirect") ?? searchParams.get("redirect");
      const rawRememberMe =
        hashParams.get("rememberMe") ?? searchParams.get("rememberMe");
      const rememberMe = rawRememberMe !== "false";
      const redirectTo = sanitizeRedirectPath(
        rawRedirect && rawRedirect !== "/" ? rawRedirect : "/user",
        "/user"
      );

      if (
        typeof window !== "undefined" &&
        window.history?.replaceState &&
        (accessToken || refreshToken || code || state || error)
      ) {
        window.history.replaceState(null, "", "/auth/callback");
      }

      if (error) {
        if (isMountedRef.current) {
          setRetryRedirect(redirectTo);
          setErrorMessage(resolveOAuthErrorMessage(error));
        }
        return;
      }

      try {
        if (accessToken) {
          const loadedUser = await setSessionRef.current(
            {
              accessToken,
              refreshToken: refreshToken ?? "",
            },
            rememberMe
          );
          if (!loadedUser) {
            if (isMountedRef.current) {
              setRetryRedirect(redirectTo);
              setErrorMessage("Không thể hoàn tất xác thực tài khoản.");
            }
            return;
          }
          if (isMountedRef.current) routerRef.current.replace(redirectTo);
          return;
        }

        if (code && state) {
          const query = new URLSearchParams({ code, state }).toString();
          const callbackEndpoint =
            provider === "google"
              ? `/api/v1/auth/google/callback?${query}`
              : `/api/v1/auth/github/callback?${query}`;
          const response = await apiFetch<AuthTokensResponse>(
            callbackEndpoint,
            {
              method: "GET",
            }
          );
          const loadedUser = await setSessionRef.current(
            {
              accessToken: response.data.accessToken,
              refreshToken: response.data.refreshToken,
            },
            rememberMe
          );
          if (!loadedUser) {
            if (isMountedRef.current) {
              setRetryRedirect(redirectTo);
              setErrorMessage("Không thể hoàn tất xác thực tài khoản.");
            }
            return;
          }
          if (isMountedRef.current) routerRef.current.replace(redirectTo);
          return;
        }

        if (isMountedRef.current) {
          setRetryRedirect(redirectTo);
          setErrorMessage("Không thể hoàn tất xác thực tài khoản.");
        }
      } catch (err) {
        if (isMountedRef.current) {
          setRetryRedirect(redirectTo);
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Không thể hoàn tất xác thực tài khoản."
          );
        }
      }
    }

    void completeAuth();

    return () => {
      isMountedRef.current = false;
    };
  }, [searchParams]);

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
            <Link
              href={`/login?redirect=${encodeURIComponent(retryRedirect)}`}
              className="flex-1"
            >
              <Button type="button" className="min-h-11 w-full gap-2">
                <LogIn className="h-4 w-4" />
                <span>Thử đăng nhập lại</span>
              </Button>
            </Link>
            <Link href="/" className="flex-1">
              <Button variant="outline" className="min-h-11 w-full">
                Về trang chủ (/)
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
