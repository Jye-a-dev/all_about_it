"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import type { Role } from "@/config/rbac.config";
import { usePermission } from "@/hooks/use-permission";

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
  const { hasRole, isAuthenticated, isLoading } = usePermission();

  const allowed = hasRole(minRole);

  useEffect(() => {
    if (mode !== "redirect" || isLoading || allowed) {
      return;
    }

    if (isAuthenticated) {
      router.replace(fallbackTo);
    } else {
      router.replace("/");
    }
  }, [mode, isLoading, allowed, isAuthenticated, router, fallbackTo]);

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
        className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-zinc-500 dark:text-zinc-400"
      >
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Verifying session &amp; permissions...</span>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-sm text-zinc-500 dark:text-zinc-400"
      >
        <ShieldAlert className="h-5 w-5 text-amber-500" />
        <span>Access restricted. Redirecting...</span>
      </div>
    );
  }

  return <>{children}</>;
}
