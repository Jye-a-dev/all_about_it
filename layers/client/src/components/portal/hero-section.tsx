import Link from "next/link";
import { ArrowRight, Calculator, GitBranch, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HERO_COPY } from "@/constants/copy";

export function HeroSection() {
  return (
    <section className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="workbench-reveal mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <Terminal className="h-3.5 w-3.5" />
          <span>{HERO_COPY.badge}</span>
        </div>

        <h1 className="mt-5 max-w-3xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-100">
          {HERO_COPY.headline}
        </h1>

        <p className="mt-4 max-w-2xl text-base text-zinc-600 sm:text-lg dark:text-zinc-400">
          {HERO_COPY.subtitle}
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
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
          <Link href="/learn/skill-tree" className="w-full sm:w-auto">
            <Button
              variant="outline"
              size="lg"
              className="workbench-card-interactive min-h-12 w-full gap-2 sm:w-auto"
            >
              <GitBranch className="h-4 w-4" />
              <span>{HERO_COPY.secondaryCta}</span>
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
