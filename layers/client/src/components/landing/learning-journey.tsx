"use client";

import { useRef, type CSSProperties } from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, BookOpen, Code2, Wrench } from "lucide-react";
import { LEARNING_JOURNEY_COPY } from "@/constants/copy";
import { prefersReducedMotion, WORKBENCH_EASE } from "@/lib/motion";

const STEP_ICONS = [BookOpen, Code2, Wrench] as const;

export function LearningJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const connectorRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const section = sectionRef.current;
      const connector = connectorRef.current;
      if (
        !section ||
        !connector ||
        prefersReducedMotion() ||
        typeof window.requestAnimationFrame !== "function"
      ) {
        return;
      }

      let reverted = false;
      let revertFn: (() => void) | undefined;

      void import("gsap/ScrollTrigger").then(({ ScrollTrigger }) => {
        if (reverted) return;
        gsap.registerPlugin(ScrollTrigger);
        const mm = gsap.matchMedia();
        mm.add("(prefers-reduced-motion: no-preference)", () => {
          gsap.fromTo(
            connector,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: 0.65,
              ease: WORKBENCH_EASE,
              scrollTrigger: {
                trigger: section,
                start: "top 80%",
                once: true,
              },
            }
          );
        });
        revertFn = () => mm.revert();
      });

      return () => {
        reverted = true;
        revertFn?.();
      };
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      aria-labelledby="learning-journey-heading"
      className="border-y border-zinc-200 bg-zinc-50/70 py-12 sm:py-16 dark:border-zinc-800 dark:bg-zinc-900/40"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="workbench-reveal max-w-2xl">
          <h2
            id="learning-journey-heading"
            className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100"
          >
            {LEARNING_JOURNEY_COPY.heading}
          </h2>
          <p className="mt-2 text-sm text-zinc-600 sm:text-base dark:text-zinc-400">
            {LEARNING_JOURNEY_COPY.subtitle}
          </p>
        </div>

        <div className="relative mt-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-6 right-16 left-16 hidden h-0.5 overflow-hidden bg-zinc-200 md:block dark:bg-zinc-800"
          >
            <div
              ref={connectorRef}
              className="h-full w-full origin-left bg-zinc-900 dark:bg-zinc-100"
            />
          </div>

          <div className="relative grid grid-cols-1 gap-5 md:grid-cols-3">
            {LEARNING_JOURNEY_COPY.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx] ?? BookOpen;
              return (
                <article
                  key={step.stepNumber}
                  style={{ "--stagger-index": idx } as CSSProperties}
                  className="workbench-stagger workbench-card-interactive workbench-spotlight flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {step.stepNumber}
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>

                    <h3 className="mt-4 text-base font-bold text-zinc-900 sm:text-lg dark:text-zinc-100">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {step.description}
                    </p>
                  </div>

                  {step.ctaHref && step.ctaLabel ? (
                    <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-900">
                      <Link
                        href={step.ctaHref}
                        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-zinc-900 transition-colors hover:text-zinc-600 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:text-zinc-100 dark:hover:text-zinc-300 dark:focus-visible:ring-zinc-100"
                      >
                        <span>{step.ctaLabel}</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
