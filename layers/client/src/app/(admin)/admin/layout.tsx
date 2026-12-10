"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { RoleGuard } from "@/components/auth";
import {
  ADMIN_NAV_ITEMS,
  AdminSidebar,
} from "@/components/layout/admin-sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth-provider";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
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
                className="min-h-[44px] min-w-[44px] p-0 md:hidden"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <div className="min-w-0">
                <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  Admin / {activeItem.screenId}
                </p>
                <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeItem.label}
                </h1>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
        </div>
      </div>
    </RoleGuard>
  );
}
