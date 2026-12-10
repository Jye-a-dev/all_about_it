import type { CSSProperties } from "react";
import { Cpu, FolderTree, Scale } from "lucide-react";
import { VALUE_PILLARS_COPY } from "@/constants/copy";

const PILLAR_ICONS = [Cpu, Scale, FolderTree] as const;

export function ValuePillars() {
  return (
    <section
      aria-labelledby="value-pillars-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="workbench-reveal max-w-2xl">
        <h2
          id="value-pillars-heading"
          className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100"
        >
          {VALUE_PILLARS_COPY.heading}
        </h2>
        <p className="mt-2 text-sm text-zinc-600 sm:text-base dark:text-zinc-400">
          {VALUE_PILLARS_COPY.subtitle}
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {VALUE_PILLARS_COPY.pillars.map((pillar, idx) => {
          const Icon = PILLAR_ICONS[idx] ?? Cpu;
          return (
            <article
              key={pillar.id}
              style={{ "--stagger-index": idx } as CSSProperties}
              className="workbench-stagger workbench-card-interactive rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-zinc-900 sm:text-lg dark:text-zinc-100">
                {pillar.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {pillar.description}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
