"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookmarkCheck,
  FilePlus2,
  LayoutDashboard,
  Settings,
  Sparkles,
} from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { USER_WORKSPACE_COPY } from "@/constants/copy";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/utils/cn";

export default function UserWorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname() || "/user";
  const { hasRole } = usePermission();
  const isContributor = hasRole("CONTRIBUTOR");

  const activeNavItems = [
    {
      href: "/user",
      label: USER_WORKSPACE_COPY.nav.overview,
      icon: LayoutDashboard,
      exact: true,
    },
    {
      href: "/user/presets",
      label: USER_WORKSPACE_COPY.nav.presets,
      icon: BookmarkCheck,
      exact: false,
    },
    {
      href: "/user/settings",
      label: USER_WORKSPACE_COPY.nav.settings,
      icon: Settings,
      exact: false,
    },
  ];

  const upcomingNavItems = [
    {
      href: "/user/ai-copilot",
      label: USER_WORKSPACE_COPY.nav.aiCopilot,
      icon: Sparkles,
      visible: true,
    },
    {
      href: "/user/contribute",
      label: USER_WORKSPACE_COPY.nav.contribute,
      icon: FilePlus2,
      visible: isContributor,
    },
  ].filter((item) => item.visible);

  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 lg:sticky lg:top-20 lg:w-56">
          <nav
            aria-label="Điều hướng không gian cá nhân"
            className="flex gap-1.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xs lg:flex-col lg:p-2 dark:border-zinc-800 dark:bg-zinc-950"
          >
            {activeNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? pathname === item.href
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                    isActive
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {upcomingNavItems.length > 0 ? (
              <div className="hidden border-t border-zinc-200 pt-1.5 lg:block dark:border-zinc-800" />
            ) : null}

            {upcomingNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  className="flex min-h-[44px] shrink-0 cursor-not-allowed items-center justify-between gap-2 rounded-lg px-3 text-xs font-medium text-zinc-400 opacity-70 dark:text-zinc-500"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] dark:border-zinc-800 dark:bg-zinc-900">
                    {USER_WORKSPACE_COPY.nav.comingSoonBadge}
                  </span>
                </span>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </RoleGuard>
  );
}
