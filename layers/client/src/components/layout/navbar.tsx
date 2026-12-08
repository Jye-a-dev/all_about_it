"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Layers,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  X,
} from "lucide-react";
import { NAV_ITEMS, type Role } from "@/config/rbac.config";
import { usePermission } from "@/hooks/use-permission";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

const ROLE_BADGE_STYLES: Record<Role, string> = {
  GUEST:
    "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  MEMBER:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300",
  CONTRIBUTOR:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  ADMIN:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
};

function subscribeTheme(callback: () => void) {
  window.addEventListener("allaboutit-theme-change", callback);
  return () => window.removeEventListener("allaboutit-theme-change", callback);
}

function getThemeSnapshot(): boolean {
  const saved =
    typeof window !== "undefined" &&
    typeof window.localStorage?.getItem === "function"
      ? window.localStorage.getItem("allaboutit_theme")
      : null;
  if (saved) return saved === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function ThemeToggle() {
  const isDark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => false
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const toggleTheme = () => {
    const next = !isDark;
    if (typeof window.localStorage?.setItem === "function") {
      window.localStorage.setItem("allaboutit_theme", next ? "dark" : "light");
    }
    document.documentElement.classList.toggle("dark", next);
    window.dispatchEvent(new Event("allaboutit-theme-change"));
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="h-9 w-9 p-0"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, role, isAuthenticated, isLoading, loginWithGitHub, logout } =
    useAuth();
  const { canVisit } = usePermission();

  const visibleNavItems = NAV_ITEMS.filter((item) => canVisit(item.href));

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <Layers className="h-5 w-5" />
            <span>AllAboutIT</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {visibleNavItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      <Shield className="h-2.5 w-2.5" />
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {isLoading ? (
            <div
              aria-label="Loading session"
              className="h-8 w-24 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800"
            />
          ) : isAuthenticated && user ? (
            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 dark:border-zinc-800 dark:bg-zinc-900">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-300 text-[10px] font-bold text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100">
                    {user.username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {user.username}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-1.5 py-0.5 text-[10px] font-semibold",
                    ROLE_BADGE_STYLES[role]
                  )}
                >
                  {role}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void logout()}
                aria-label="Đăng xuất"
                className="gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Đăng xuất</span>
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={loginWithGitHub}
              className="hidden gap-1.5 sm:inline-flex"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Đăng nhập GitHub</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle mobile menu"
            aria-expanded={mobileOpen}
            className="h-9 w-9 p-0 md:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden dark:border-zinc-800 dark:bg-zinc-950">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {visibleNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>

          <div className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            {isAuthenticated && user ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {user.username}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-1.5 py-0.5 text-[10px] font-semibold",
                      ROLE_BADGE_STYLES[role]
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
                    setMobileOpen(false);
                    void logout();
                  }}
                >
                  Đăng xuất
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={loginWithGitHub}
                className="w-full gap-1.5"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Đăng nhập GitHub</span>
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
