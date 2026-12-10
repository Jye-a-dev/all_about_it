import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Code2, Wrench } from "lucide-react";
import { LEARNING_JOURNEY_COPY } from "@/constants/copy";

const STEP_ICONS = [BookOpen, Code2, Wrench] as const;

export function LearningJourney() {
  return (
    <section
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

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {LEARNING_JOURNEY_COPY.steps.map((step, idx) => {
            const Icon = STEP_ICONS[idx] ?? BookOpen;
            return (
              <article
                key={step.stepNumber}
                style={{ "--stagger-index": idx } as CSSProperties}
                className="workbench-stagger workbench-card-interactive flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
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
                  <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-900">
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
    </section>
  );
}
