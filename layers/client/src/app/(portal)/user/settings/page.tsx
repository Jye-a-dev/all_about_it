"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  GitBranch,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { USER_SETTINGS_COPY } from "@/constants/copy";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { CalculatorScale } from "@/types/calculator";
import { cn } from "@/utils/cn";

type ThemePref = "light" | "dark" | "system";
const SCALE_OPTIONS: readonly CalculatorScale[] = [
  "Solo",
  "ĐAMH",
  "ĐATN",
  "Start Up",
];

export default function UserSettingsPage() {
  const {
    user,
    role,
    loginWithGitHub,
    loginWithGoogle,
    logout,
    refreshSession,
  } = useAuth();

  const [usernameOverride, setUsernameOverride] = useState<string | null>(null);
  const username = usernameOverride ?? user?.username ?? "";
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [themePref, setThemePref] = useState<ThemePref>(() => {
    if (typeof window === "undefined") return "system";
    const savedTheme = window.localStorage?.getItem("allaboutit_theme");
    return savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : "system";
  });

  const [defaultScale, setDefaultScale] = useState<CalculatorScale>(() => {
    if (typeof window === "undefined") return "ĐAMH";
    const savedScale = window.localStorage?.getItem("allaboutit_default_scale");
    return savedScale &&
      (SCALE_OPTIONS as readonly string[]).includes(savedScale)
      ? (savedScale as CalculatorScale)
      : "ĐAMH";
  });

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 2600);
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = username.trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      setProfileError(USER_SETTINGS_COPY.profile.usernameLengthError);
      return;
    }

    setProfileError(null);
    setIsSavingProfile(true);
    try {
      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({ username: trimmed }),
      });
      await refreshSession();
      showToast(USER_SETTINGS_COPY.profile.saveSuccess);
    } catch (err) {
      if (err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 405)) {
        showToast(USER_SETTINGS_COPY.profile.saveFallbackNotice);
      } else {
        setProfileError(
          err instanceof Error
            ? err.message
            : USER_SETTINGS_COPY.profile.saveFallbackNotice
        );
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleThemeChange = (next: ThemePref) => {
    setThemePref(next);
    if (typeof window === "undefined") return;
    if (next === "system") {
      window.localStorage?.removeItem("allaboutit_theme");
      const systemDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;
      document.documentElement.classList.toggle("dark", systemDark);
    } else {
      window.localStorage?.setItem("allaboutit_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
    }
    window.dispatchEvent(new Event("allaboutit-theme-change"));
    showToast(USER_SETTINGS_COPY.preferences.savedToast);
  };

  const handleScaleChange = (next: CalculatorScale) => {
    setDefaultScale(next);
    if (typeof window !== "undefined") {
      window.localStorage?.setItem("allaboutit_default_scale", next);
    }
    showToast(USER_SETTINGS_COPY.preferences.savedToast);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const githubLinked = Boolean(user?.githubId);
  const googleLinked = Boolean(user?.googleId);
  const emailLinked = Boolean(user?.email);

  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <div className="space-y-6">
        <header className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {USER_SETTINGS_COPY.badge}
          </p>
          <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            <Settings className="h-6 w-6" />
            <h1>{USER_SETTINGS_COPY.heading}</h1>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            {USER_SETTINGS_COPY.subtitle}
          </p>
        </header>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {USER_SETTINGS_COPY.profile.heading}
          </h2>
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="mt-4 grid gap-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="settings-username"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {USER_SETTINGS_COPY.profile.usernameLabel}
              </label>
              <Input
                id="settings-username"
                value={username}
                onChange={(e) => setUsernameOverride(e.target.value)}
                error={profileError ?? undefined}
                className="min-h-11"
              />
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {USER_SETTINGS_COPY.profile.emailLabel}
              </label>
              <Input
                id="settings-email"
                value={user?.email ?? USER_SETTINGS_COPY.profile.noEmail}
                readOnly
                disabled
                className="min-h-11 opacity-75"
              />
            </div>

            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={isSavingProfile}
                className="min-h-11"
              >
                {isSavingProfile
                  ? USER_SETTINGS_COPY.profile.savingButton
                  : USER_SETTINGS_COPY.profile.saveButton}
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {USER_SETTINGS_COPY.connections.heading}
          </h2>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {USER_SETTINGS_COPY.connections.subtitle}
          </p>

          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center gap-3">
                <GitBranch className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {USER_SETTINGS_COPY.connections.githubLabel}
                </span>
              </div>
              {githubLinked ? (
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {USER_SETTINGS_COPY.connections.connectedBadge}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => loginWithGitHub("/user/settings")}
                  className="min-h-11"
                >
                  {USER_SETTINGS_COPY.connections.connectButton}
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center gap-3">
                <KeyRound className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {USER_SETTINGS_COPY.connections.googleLabel}
                </span>
              </div>
              {googleLinked ? (
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {USER_SETTINGS_COPY.connections.connectedBadge}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => loginWithGoogle("/user/settings")}
                  className="min-h-11"
                >
                  {USER_SETTINGS_COPY.connections.connectButton}
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {USER_SETTINGS_COPY.connections.emailOtpLabel}
                </span>
              </div>
              <span
                className={cn(
                  "rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium",
                  emailLinked
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                )}
              >
                {emailLinked
                  ? USER_SETTINGS_COPY.connections.connectedBadge
                  : USER_SETTINGS_COPY.connections.notConnectedBadge}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {USER_SETTINGS_COPY.preferences.heading}
          </h2>

          <div className="mt-4 space-y-5">
            <div>
              <p className="mb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {USER_SETTINGS_COPY.preferences.themeLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      id: "light",
                      label: USER_SETTINGS_COPY.preferences.themeOptions.light,
                      icon: Sun,
                    },
                    {
                      id: "dark",
                      label: USER_SETTINGS_COPY.preferences.themeOptions.dark,
                      icon: Moon,
                    },
                    {
                      id: "system",
                      label: USER_SETTINGS_COPY.preferences.themeOptions.system,
                      icon: Monitor,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = themePref === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleThemeChange(item.id)}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-default-scale"
                className="mb-2 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {USER_SETTINGS_COPY.preferences.defaultScaleLabel}
              </label>
              <CustomSelect
                id="settings-default-scale"
                value={defaultScale}
                onChange={(val) => handleScaleChange(val as CalculatorScale)}
                ariaLabel={USER_SETTINGS_COPY.preferences.defaultScaleLabel}
                searchable={false}
                options={SCALE_OPTIONS.map((scale) => ({
                  value: scale,
                  label: scale,
                }))}
                className="max-w-xs"
                triggerClassName="min-h-11"
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {USER_SETTINGS_COPY.session.heading}
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="space-y-1 text-xs">
              <p className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {USER_SETTINGS_COPY.session.roleLabel}:{" "}
                  <code className="font-mono font-semibold">{role}</code>
                </span>
              </p>
              <p className="text-zinc-500 dark:text-zinc-400">
                {USER_SETTINGS_COPY.session.statusLabel}:{" "}
                {USER_SETTINGS_COPY.session.activeStatus}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={isLoggingOut}
              onClick={() => void handleLogout()}
              className="min-h-11 gap-2 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-4 w-4" />
              <span>
                {isLoggingOut
                  ? USER_SETTINGS_COPY.session.loggingOutButton
                  : USER_SETTINGS_COPY.session.logoutButton}
              </span>
            </Button>
          </div>
        </section>

        {toastMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="workbench-panel-in fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-xs font-medium text-white shadow-lg dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
        ) : null}
      </div>
    </RoleGuard>
  );
}
