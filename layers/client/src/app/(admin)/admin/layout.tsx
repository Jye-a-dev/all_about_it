"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LogOut, Menu } from "lucide-react";
import { RoleGuard } from "@/components/auth";
import {
  ADMIN_NAV_ITEMS,
  AdminSidebar,
} from "@/components/layout/admin-sidebar";
import { ThemeToggle } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { APP_COPY } from "@/constants/copy";
import { useAuth } from "@/providers/auth-provider";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname() || "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem =
    ADMIN_NAV_ITEMS.find((item) =>
      item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`)
    ) ?? ADMIN_NAV_ITEMS[0];

  return (
    <RoleGuard minRole="ADMIN" mode="redirect" fallbackTo="/403">
      <div className="flex min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <AdminSidebar
          user={user}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 sm:px-6 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMobileOpen(true)}
                aria-label="Mở menu quản trị"
                className="min-h-11 min-w-11 p-0 md:hidden"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <div className="min-w-0">
                <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  {pathname}
                </p>
                <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeItem.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="hidden min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Về Web Portal</span>
              </Link>

              <ThemeToggle />

              {user ? (
                <div className="flex items-center gap-2">
                  <div className="hidden items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 sm:flex dark:border-zinc-800 dark:bg-zinc-900">
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={user.username}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-300 font-mono text-[10px] font-semibold text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100">
                        {user.username.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="max-w-28 truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {user.username}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void logout()}
                    aria-label={APP_COPY.nav.signOut}
                    className="min-h-11 gap-1.5 text-red-700 hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{APP_COPY.nav.signOut}</span>
                  </Button>
                </div>
              ) : null}
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>

          <footer className="border-t border-zinc-200 bg-white px-4 py-3 text-center font-mono text-[11px] text-zinc-500 sm:px-6 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            AllAboutIT Admin Governance • Read-Only CMS Mirror
          </footer>
        </div>
      </div>
    </RoleGuard>
  );
}
