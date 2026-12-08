"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { useAuth } from "@/providers/auth-provider";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <RoleGuard minRole="ADMIN" mode="redirect" fallbackTo="/403">
      <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-950">
        <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Về Portal</span>
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Shield className="h-3 w-3" />
                <span>Admin Console</span>
              </span>
            </div>
            {user ? (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {user.username} ({user.role})
              </span>
            ) : null}
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
      </div>
    </RoleGuard>
  );
}
