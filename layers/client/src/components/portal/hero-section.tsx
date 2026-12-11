"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  GitBranch,
  Layers,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HERO_COPY, PORTAL_STATUS_COPY } from "@/constants/copy";
import { prefersReducedMotion, WORKBENCH_EASE } from "@/lib/motion";
import { fetchActiveRegistry, fetchSystemHealth } from "@/lib/portal-api";

interface PortalSummaryState {
  status: "loading" | "ready" | "degraded" | "offline";
  combinationsCount: number;
  termsCount: number;
  tutorialCount: number;
}

export function HeroSection() {
  const containerRef = useRef<HTMLElement>(null);
  const [summary, setSummary] = useState<PortalSummaryState>({
    status: "loading",
    combinationsCount: 0,
    termsCount: 0,
    tutorialCount: 0,
  });

  useEffect(() => {
    let active = true;

    Promise.allSettled([fetchSystemHealth(), fetchActiveRegistry()]).then(
      ([healthResult, registryResult]) => {
        if (!active) return;

        const isOk =
          healthResult.status === "fulfilled" &&
          healthResult.value?.status === "ok";
        const isDegraded =
          healthResult.status === "fulfilled" &&
          healthResult.value?.status === "degraded";

        const registry =
          registryResult.status === "fulfilled" ? registryResult.value : null;

        setSummary({
          status: isOk ? "ready" : isDegraded ? "degraded" : "offline",
          combinationsCount: Array.isArray(registry?.combinations)
            ? registry.combinations.length
            : 0,
          termsCount: Array.isArray(registry?.notes?.terms)
            ? registry.notes.terms.length
            : 0,
          tutorialCount: Array.isArray(registry?.tutorial)
            ? registry.tutorial.length
            : 0,
        });
      }
    );

    return () => {
      active = false;
    };
  }, []);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root || prefersReducedMotion()) return;
      const items = root.querySelectorAll<HTMLElement>("[data-hero-item]");
      if (items.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({ defaults: { ease: WORKBENCH_EASE } });
        tl.from(items, {
          opacity: 0,
          y: 12,
          duration: 0.34,
          stagger: 0.07,
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  return (
    <section
      ref={containerRef}
      className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div
          data-hero-item=""
          className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>{HERO_COPY.badge}</span>
        </div>

        <h1
          data-hero-item=""
          className="mt-5 max-w-3xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-100"
        >
          {HERO_COPY.headline}
        </h1>

        <p
          data-hero-item=""
          className="mt-4 max-w-2xl text-base text-zinc-600 sm:text-lg dark:text-zinc-400"
        >
          {HERO_COPY.subtitle}
        </p>

        <div
          data-hero-item=""
          className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
        >
          <Link href="/calculator" className="w-full sm:w-auto">
            <Button
              size="lg"
              className="workbench-card-interactive min-h-12 w-full gap-2 sm:w-auto"
            >
              <Calculator className="h-4 w-4" />
              <span>{HERO_COPY.primaryCta}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/programing_language" className="w-full sm:w-auto">
            <Button
              variant="outline"
              size="lg"
              className="workbench-card-interactive min-h-12 w-full gap-2 sm:w-auto"
            >
              <GitBranch className="h-4 w-4" />
              <span>{HERO_COPY.secondaryCta}</span>
            </Button>
          </Link>
          <Link href="/framework" className="w-full sm:w-auto">
            <Button
              variant="ghost"
              size="lg"
              className="workbench-card-interactive min-h-12 w-full gap-2 sm:w-auto"
            >
              <Layers className="h-4 w-4" />
              <span>Khám phá Framework</span>
            </Button>
          </Link>
        </div>

        {summary.status !== "offline" ? (
          <div
            data-hero-item=""
            className="mt-8 inline-flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-zinc-200 bg-zinc-50/80 px-3.5 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
              <CheckCircle2
                className={
                  summary.status === "ready"
                    ? "h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                    : "h-3.5 w-3.5 text-amber-500"
                }
              />
              <span>
                {summary.status === "loading"
                  ? PORTAL_STATUS_COPY.checkingLabel
                  : summary.status === "ready"
                    ? PORTAL_STATUS_COPY.readyLabel
                    : PORTAL_STATUS_COPY.degradedLabel}
              </span>
            </span>

            {summary.combinationsCount > 0 ? (
              <span className="font-mono tabular-nums">
                {summary.combinationsCount}{" "}
                {PORTAL_STATUS_COPY.combinationsUnit}
              </span>
            ) : null}

            {summary.termsCount > 0 ? (
              <span className="font-mono tabular-nums">
                {summary.termsCount} {PORTAL_STATUS_COPY.termsUnit}
              </span>
            ) : null}

            {summary.tutorialCount > 0 ? (
              <span className="font-mono tabular-nums">
                {summary.tutorialCount} {PORTAL_STATUS_COPY.tutorialUnit}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
