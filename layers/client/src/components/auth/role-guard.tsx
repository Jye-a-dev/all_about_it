"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import type { Role } from "@/config/rbac.config";
import { usePermission } from "@/hooks/use-permission";
import { sanitizeRedirectPath } from "@/lib/security-guard";

export interface RoleGuardProps {
  minRole: Role;
  mode?: "hide" | "redirect";
  fallbackTo?: string;
  fallback?: ReactNode;
  children: ReactNode;
}

export function RoleGuard({
  minRole,
  mode = "hide",
  fallbackTo = "/403",
  fallback = null,
  children,
}: RoleGuardProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { hasRole, isAuthenticated, isLoading } = usePermission();

  const allowed = hasRole(minRole);

  useEffect(() => {
    if (mode !== "redirect" || isLoading || allowed) {
      return;
    }

    if (isAuthenticated) {
      router.replace(sanitizeRedirectPath(fallbackTo, "/403"));
    } else {
      const safeTarget = sanitizeRedirectPath(pathname);
      router.replace(`/401?redirect=${encodeURIComponent(safeTarget)}`);
    }
  }, [mode, isLoading, allowed, isAuthenticated, router, fallbackTo, pathname]);

  if (mode === "hide") {
    if (isLoading || !allowed) {
      return <>{fallback}</>;
    }
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto flex min-h-[40vh] w-full max-w-4xl flex-col justify-center gap-4 px-4 py-8"
      >
        <div className="h-6 w-48 rounded-md bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-24 w-full rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
        <span className="sr-only">Đang xác thực phiên đăng nhập và quyền truy cập</span>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
      >
        <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        <span>Đang chuyển hướng kiểm tra quyền truy cập...</span>
      </div>
    );
  }

  return <>{children}</>;
}
