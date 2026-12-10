"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  GraduationCap,
  Layers3,
  Rocket,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GOAL_NAVIGATOR_COPY } from "@/constants/copy";
import { cn } from "@/utils/cn";

type GoalItem = (typeof GOAL_NAVIGATOR_COPY.goals)[number];
type GoalId = GoalItem["id"];

const GOAL_ICONS: Record<GoalId, typeof Compass> = {
  zero: BookOpen,
  "course-project": Layers3,
  capstone: GraduationCap,
  mvp: Rocket,
};

export function GoalNavigator() {
  const [selectedId, setSelectedId] = useState<GoalId>(
    GOAL_NAVIGATOR_COPY.goals[0].id
  );

  const selectedGoal =
    GOAL_NAVIGATOR_COPY.goals.find((goal) => goal.id === selectedId) ??
    GOAL_NAVIGATOR_COPY.goals[0];

  const SelectedIcon = GOAL_ICONS[selectedGoal.id];

  return (
    <section
      aria-labelledby="goal-navigator-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="workbench-reveal max-w-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          <Compass className="h-4 w-4" />
          <span>Định hướng theo mục tiêu</span>
        </div>
        <h2
          id="goal-navigator-heading"
          className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100"
        >
          {GOAL_NAVIGATOR_COPY.heading}
        </h2>
        <p className="mt-2 text-sm text-zinc-600 sm:text-base dark:text-zinc-400">
          {GOAL_NAVIGATOR_COPY.subtitle}
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          role="tablist"
          aria-label={GOAL_NAVIGATOR_COPY.selectorAriaLabel}
          className="flex flex-col gap-3 lg:col-span-5"
        >
          {GOAL_NAVIGATOR_COPY.goals.map((goal, idx) => {
            const Icon = GOAL_ICONS[goal.id];
            const isSelected = goal.id === selectedGoal.id;

            return (
              <button
                key={goal.id}
                type="button"
                role="tab"
                id={`goal-tab-${goal.id}`}
                aria-selected={isSelected}
                aria-controls={`goal-panel-${goal.id}`}
                style={{ "--stagger-index": idx } as CSSProperties}
                onClick={() => setSelectedId(goal.id)}
                className={cn(
                  "workbench-stagger workbench-card-interactive flex min-h-14 w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
                  isSelected
                    ? "border-zinc-900 bg-zinc-900 text-white shadow-xs dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-zinc-900/80"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
                    isSelected
                      ? "border-zinc-700 bg-zinc-800 text-white dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-950"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold sm:text-base">
                    {goal.title}
                  </span>
                  <span
                    className={cn(
                      "mt-1 block text-xs leading-relaxed",
                      isSelected
                        ? "text-zinc-300 dark:text-zinc-700"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {goal.audience}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div
          key={selectedGoal.id}
          role="tabpanel"
          id={`goal-panel-${selectedGoal.id}`}
          aria-labelledby={`goal-tab-${selectedGoal.id}`}
          className="workbench-panel-in flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
                <SelectedIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {GOAL_NAVIGATOR_COPY.audienceLabel}
                </p>
                <h3 className="text-lg font-bold text-zinc-900 sm:text-xl dark:text-zinc-100">
                  {selectedGoal.title}
                </h3>
              </div>
            </div>

            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
              {selectedGoal.audience}
            </p>

            <div className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {GOAL_NAVIGATOR_COPY.guidanceLabel}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {selectedGoal.guidance}
              </p>
            </div>

            <div className="mt-6">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {GOAL_NAVIGATOR_COPY.focusLabel}
              </p>
              <ul className="mt-3 space-y-2.5">
                {selectedGoal.focusPoints.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-sm text-zinc-600 dark:text-zinc-400"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <Link href={selectedGoal.ctaHref} className="inline-block w-full sm:w-auto">
              <Button
                size="lg"
                className="workbench-card-interactive min-h-12 w-full gap-2 sm:w-auto"
              >
                <span>{selectedGoal.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
