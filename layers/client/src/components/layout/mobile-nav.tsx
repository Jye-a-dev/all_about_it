"use client";

import Link from "next/link";
import { LogIn, LogOut } from "lucide-react";
import type { NavItem } from "@/config/rbac.config";
import { APP_COPY } from "@/constants/copy";
import type { SanitizedUser } from "@/types/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

export interface MobileNavProps {
  open: boolean;
  pathname: string;
  navItems: readonly NavItem[];
  user: SanitizedUser | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => Promise<void>;
}

export function MobileNav({
  open,
  pathname,
  navItems,
  user,
  isAuthenticated,
  onClose,
  onOpenAuthModal,
  onLogout,
}: MobileNavProps) {
  if (!open) return null;

  const safeItems = navItems.filter((item) => item.href !== "/admin");

  return (
    <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden dark:border-zinc-800 dark:bg-zinc-950">
      <nav
        aria-label={APP_COPY.nav.mobileAriaLabel}
        className="flex flex-col gap-1"
      >
        {safeItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                active
                  ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
                  : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              )}
            >
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200 font-mono text-[11px] font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {user.username}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onClose();
                void onLogout();
              }}
              className="min-h-11 gap-1.5 text-red-700 hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{APP_COPY.nav.signOut}</span>
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onClose();
              onOpenAuthModal();
            }}
            className="min-h-11 w-full gap-1.5"
          >
            <LogIn className="h-4 w-4" />
            <span>{APP_COPY.nav.signIn}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
