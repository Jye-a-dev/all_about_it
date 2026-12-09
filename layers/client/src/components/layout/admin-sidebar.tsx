"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Database,
  History,
  LayoutDashboard,
  Shield,
  Users,
  X,
} from "lucide-react";
import type { SanitizedUser } from "@/types/auth";
import { cn } from "@/utils/cn";

export interface AdminNavItem {
  label: string;
  href: string;
  screenId: string;
  exact?: boolean;
  icon: typeof LayoutDashboard;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    label: "Tổng quan & CMS Sync",
    href: "/admin",
    screenId: "SCR-07",
    exact: true,
    icon: LayoutDashboard,
  },
  {
    label: "TechStacks & Templates",
    href: "/admin/stacks",
    screenId: "SCR-08",
    icon: Database,
  },
  {
    label: "Lịch sử Sync & Rollback",
    href: "/admin/sync-logs",
    screenId: "SCR-09",
    icon: History,
  },
  {
    label: "Người dùng & Phân quyền",
    href: "/admin/users",
    screenId: "SCR-10",
    icon: Users,
  },
];

export interface AdminSidebarProps {
  user: SanitizedUser | null;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function SidebarContent({
  user,
  onNavigate,
}: {
  user: SanitizedUser | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || "/admin";

  return (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-zinc-950">
      <div>
        <div className="flex h-14 items-center gap-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
          <span className="flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900">
            <Shield className="h-3.5 w-3.5 text-zinc-800 dark:text-zinc-200" />
          </span>
          <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Admin Console
          </span>
          <span className="ml-auto font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            SHELL-02
          </span>
        </div>

        <nav
          aria-label="Admin navigation"
          className="flex flex-col gap-1 p-3"
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                  active
                    ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                  {item.screenId}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {user.username}
              </p>
              <p className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {user.role}
              </p>
            </div>
          </div>
        ) : null}

        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 dark:focus-visible:ring-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Về Cổng chính (/)</span>
        </Link>
      </div>
    </div>
  );
}

export function AdminSidebar({
  user,
  mobileOpen = false,
  onCloseMobile,
}: AdminSidebarProps) {
  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-zinc-200 md:block dark:border-zinc-800">
        <SidebarContent user={user} />
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
        >
          <div
            className="fixed inset-0 bg-zinc-950/50"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng menu quản trị"
              className="absolute top-2 right-2 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent user={user} onNavigate={onCloseMobile} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
