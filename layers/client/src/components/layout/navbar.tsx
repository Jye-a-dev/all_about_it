"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  FilePlus2,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { NAV_ITEMS } from "@/config/rbac.config";
import { APP_COPY } from "@/constants/copy";
import { usePermission } from "@/hooks/use-permission";
import { useAuth } from "@/providers/auth-provider";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { MobileNav } from "@/components/layout/mobile-nav";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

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

export function ThemeToggle() {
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
      aria-label={isDark ? APP_COPY.nav.switchToLight : APP_COPY.nav.switchToDark}
      className="min-h-11 min-w-11 p-0 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

export function Navbar() {
  const pathname = usePathname() || "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const { user, role, isAuthenticated, isLoading, logout } = useAuth();
  const { canVisit } = usePermission();

  const safeRedirect = sanitizeRedirectPath(pathname);
  const loginHref =
    safeRedirect !== "/"
      ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
      : "/login";
  const registerHref =
    safeRedirect !== "/"
      ? `/register?redirect=${encodeURIComponent(safeRedirect)}`
      : "/register";

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.href !== "/admin" && canVisit(item.href)
  );

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <BrandLogo variant="full" size="md" showVersion priority />

          <nav
            aria-label={APP_COPY.nav.mainAriaLabel}
            className="hidden items-center gap-1 md:flex"
          >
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
                    "relative inline-flex min-h-11 items-center px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                    active
                      ? "text-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <span>{item.label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-0.5 bg-zinc-900 dark:bg-zinc-100"
                    />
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
              className="h-9 w-24 rounded-lg bg-zinc-200 dark:bg-zinc-800"
            />
          ) : isAuthenticated && user ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="flex min-h-11 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-left transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:focus-visible:ring-zinc-100"
              >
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
                <span className="max-w-32 truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {user.username}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
              </button>

              {accountMenuOpen ? (
                <div
                  role="menu"
                  className="workbench-panel-in absolute right-0 mt-1.5 w-52 rounded-lg border border-zinc-200 bg-white p-1 shadow-md dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <Link
                    href="/user"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{APP_COPY.nav.myWorkspace}</span>
                  </Link>

                  <Link
                    href="/user/presets"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{APP_COPY.nav.myPresets}</span>
                  </Link>

                  <Link
                    href="/user/settings"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                  >
                    <Settings className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{APP_COPY.nav.settings}</span>
                  </Link>

                  {role === "CONTRIBUTOR" || role === "ADMIN" ? (
                    <Link
                      href="/user/contribute"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 text-zinc-500" />
                      <span>{APP_COPY.nav.contribute}</span>
                    </Link>
                  ) : null}

                  {role === "ADMIN" ? (
                    <Link
                      href="/admin"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                    >
                      <Shield className="h-3.5 w-3.5 text-zinc-500" />
                      <span>{APP_COPY.nav.adminConsole}</span>
                    </Link>
                  ) : null}

                  <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    aria-label={APP_COPY.nav.signOut}
                    className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{APP_COPY.nav.signOut}</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href={registerHref}
                className="inline-flex min-h-11 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 dark:focus-visible:ring-zinc-100"
              >
                Đăng ký
              </Link>
              <Link
                href={loginHref}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus-visible:ring-zinc-100"
              >
                <LogIn className="h-4 w-4" />
                <span>{APP_COPY.nav.signIn}</span>
              </Link>
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? APP_COPY.nav.closeMenuLabel : APP_COPY.nav.openMenuLabel}
            aria-expanded={mobileOpen}
            className="min-h-11 min-w-11 p-0 md:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      <MobileNav
        open={mobileOpen}
        pathname={pathname}
        navItems={visibleNavItems}
        user={user}
        isAuthenticated={isAuthenticated}
        onClose={() => setMobileOpen(false)}
        onLogout={logout}
      />
    </header>
  );
}
