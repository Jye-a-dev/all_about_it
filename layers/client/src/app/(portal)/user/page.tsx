"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  RefreshCw,
  Settings,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { PRESETS_COPY, USER_WORKSPACE_COPY } from "@/constants/copy";
import { useWorkbenchSpotlight } from "@/hooks/use-workbench-spotlight";
import { useKpiCountUp, useWorkbenchStagger } from "@/lib/motion";
import { fetchMyPresets } from "@/lib/presets-api";
import { fetchSkillTree } from "@/lib/skills-api";
import { useAuth } from "@/providers/auth-provider";
import type { PresetRecord } from "@/types/calculator";
import type { SkillTreeResponse } from "@/types/skills";

function KpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  progressPercent,
}: {
  label: string;
  value: number | string;
  subtitle: string;
  icon: typeof BookmarkCheck;
  progressPercent?: number;
}) {
  const spotRef = useWorkbenchSpotlight<HTMLDivElement>();

  return (
    <div
      ref={spotRef}
      data-workspace-card=""
      className="workbench-card-interactive workbench-spotlight rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {label}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {subtitle}
      </p>
      {typeof progressPercent === "number" ? (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full w-full origin-left rounded-full bg-emerald-500 transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${Math.min(100, Math.max(0, progressPercent)) / 100})`,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

export default function UserWorkspacePage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { user, role } = useAuth();

  const [presets, setPresets] = useState<PresetRecord[]>([]);
  const [skillTree, setSkillTree] = useState<SkillTreeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedCliId, setCopiedCliId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [presetsData, skillsData] = await Promise.all([
        fetchMyPresets(),
        fetchSkillTree(),
      ]);
      setPresets(presetsData);
      setSkillTree(skillsData);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : USER_WORKSPACE_COPY.overview.loadErrorTitle
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchMyPresets(), fetchSkillTree()])
      .then(([presetsData, skillsData]) => {
        if (!active) return;
        setPresets(presetsData);
        setSkillTree(skillsData);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : USER_WORKSPACE_COPY.overview.loadErrorTitle
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const presetCount = useKpiCountUp(presets.length);
  const completedSkills = useKpiCountUp(
    skillTree?.summary.completedNodes ?? 0
  );
  const totalSkills = skillTree?.summary.totalNodes ?? 0;
  const skillProgressPercent = skillTree?.summary.progressPercent ?? 0;

  useWorkbenchStagger(containerRef, "[data-workspace-card]", [isLoading]);

  const handleCopyCli = async (presetId: string) => {
    try {
      await navigator.clipboard.writeText(`${PRESETS_COPY.cliPrefix} ${presetId}`);
      setCopiedCliId(presetId);
      window.setTimeout(
        () => setCopiedCliId((curr) => (curr === presetId ? null : curr)),
        1800
      );
    } catch {
      // Clipboard unavailable
    }
  };

  const recentPresets = presets.slice(0, 3);

  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <div ref={containerRef} className="space-y-6">
        <header className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {user?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="h-12 w-12 rounded-full border border-zinc-200 object-cover dark:border-zinc-700"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 font-mono text-base font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
                  {(user?.username ?? "U").slice(0, 1).toUpperCase()}
                </span>
              )}

              <div className="min-w-0">
                <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {USER_WORKSPACE_COPY.overview.badge}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-bold text-zinc-950 sm:text-2xl dark:text-zinc-50">
                    {user?.username ?? USER_WORKSPACE_COPY.overview.heading}
                  </h1>
                  <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {role}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {USER_WORKSPACE_COPY.overview.subtitle}
                </p>
              </div>
            </div>

            <Link href="/user/settings" className="shrink-0">
              <Button variant="outline" className="min-h-11 gap-2">
                <Settings className="h-4 w-4" />
                <span>{USER_WORKSPACE_COPY.overview.settingsCta}</span>
              </Button>
            </Link>
          </div>
        </header>

        {isLoading ? (
          <div
            aria-label="Đang tải dữ liệu không gian cá nhân"
            className="grid gap-4 sm:grid-cols-3"
          >
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">
                    {USER_WORKSPACE_COPY.overview.loadErrorTitle}
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">{loadError}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadWorkspace()}
                className="min-h-11 gap-1.5 self-start"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{USER_WORKSPACE_COPY.overview.retryLabel}</span>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <KpiCard
                label={USER_WORKSPACE_COPY.overview.kpis.presetsTitle}
                value={presetCount}
                subtitle={USER_WORKSPACE_COPY.overview.kpis.presetsSubtitle}
                icon={BookmarkCheck}
              />
              <KpiCard
                label={USER_WORKSPACE_COPY.overview.kpis.skillsTitle}
                value={`${completedSkills} / ${totalSkills}`}
                subtitle={`${skillProgressPercent}% · ${USER_WORKSPACE_COPY.overview.kpis.skillsSubtitle}`}
                icon={BookOpen}
                progressPercent={skillProgressPercent}
              />
              <KpiCard
                label={USER_WORKSPACE_COPY.overview.kpis.accountTitle}
                value={role}
                subtitle={USER_WORKSPACE_COPY.overview.kpis.accountVerified}
                icon={ShieldCheck}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {USER_WORKSPACE_COPY.overview.recentPresetsHeading}
                  </h2>
                  <Link
                    href="/user/presets"
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    <span>{USER_WORKSPACE_COPY.overview.viewAllPresetsLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {recentPresets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center dark:border-zinc-800 dark:bg-zinc-950/40">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {USER_WORKSPACE_COPY.overview.emptyPresetsTitle}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {USER_WORKSPACE_COPY.overview.emptyPresetsDescription}
                    </p>
                    <Link href="/calculator" className="mt-4 inline-block">
                      <Button size="sm" className="min-h-11 gap-2">
                        <Calculator className="h-4 w-4" />
                        <span>
                          {USER_WORKSPACE_COPY.overview.openCalculatorLabel}
                        </span>
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentPresets.map((preset) => {
                      const cli = `${PRESETS_COPY.cliPrefix} ${preset.id}`;
                      const isCopied = copiedCliId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {preset.title}
                            </p>
                            <span className="shrink-0 rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                              {preset.scale}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
                            <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                              <Terminal className="h-3 w-3 shrink-0" />
                              <span className="truncate">{cli}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyCli(preset.id)}
                              className="inline-flex min-h-8 shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  <span>{PRESETS_COPY.copiedLabel}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>{PRESETS_COPY.copyCliLabel}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {USER_WORKSPACE_COPY.overview.recentProgressHeading}
                  </h2>
                  <Link
                    href="/programing_language"
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    <span>{USER_WORKSPACE_COPY.overview.openSkillTreeLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="space-y-2.5">
                  {(skillTree?.tracks ?? []).map((track) => (
                    <div
                      key={track.track}
                      className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {track.track}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {track.completedNodes}/{track.totalNodes} (
                          {track.progressPercent}%)
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                        <div
                          className="h-full w-full origin-left rounded-full bg-emerald-500 transition-transform duration-300 ease-out"
                          style={{
                            transform: `scaleX(${Math.min(100, Math.max(0, track.progressPercent)) / 100})`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <p className="mb-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {USER_WORKSPACE_COPY.overview.quickActionsHeading}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Link href="/calculator">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full justify-start gap-2"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        <span>Calculator</span>
                      </Button>
                    </Link>
                    <Link href="/framework">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full justify-start gap-2"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Framework</span>
                      </Button>
                    </Link>
                    <Link href="/programing_language">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full justify-start gap-2"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Ngôn ngữ</span>
                      </Button>
                    </Link>
                    <Link href="/user/presets">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full justify-start gap-2"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>My Presets</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </RoleGuard>
  );
}
