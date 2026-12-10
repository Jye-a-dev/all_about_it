"use client";

import Link from "next/link";
import { LogIn, LogOut, Shield } from "lucide-react";
import type { NavItem, Role } from "@/config/rbac.config";
import { APP_COPY } from "@/constants/copy";
import type { SanitizedUser } from "@/types/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

export interface MobileNavProps {
  open: boolean;
  pathname: string;
  navItems: readonly NavItem[];
  user: SanitizedUser | null;
  role: Role;
  isAuthenticated: boolean;
  roleBadgeStyles: Record<Role, string>;
  onClose: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => Promise<void>;
}

export function MobileNav({
  open,
  pathname,
  navItems,
  user,
  role,
  isAuthenticated,
  roleBadgeStyles,
  onClose,
  onOpenAuthModal,
  onLogout,
}: MobileNavProps) {
  if (!open) return null;

  return (
    <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden dark:border-zinc-800 dark:bg-zinc-950">
      <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
        {navItems.map((item) => {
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
                "flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
                  : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              )}
            >
              <span>{item.label}</span>
              {item.badge ? (
                <span className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <Shield className="h-3 w-3" />
                  <span>{item.badge}</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                {user.username}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium",
                  roleBadgeStyles[role]
                )}
              >
                {role}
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
              className="min-h-[44px] gap-1.5"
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
            className="min-h-[44px] w-full gap-1.5"
          >
            <LogIn className="h-4 w-4" />
            <span>{APP_COPY.nav.signIn}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
