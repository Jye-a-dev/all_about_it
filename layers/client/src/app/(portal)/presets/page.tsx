"use client";

import Link from "next/link";
import { BookmarkCheck, Calculator } from "lucide-react";
import { RoleGuard } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { PRESETS_COPY } from "@/constants/copy";

export default function PresetsPage() {
  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <BookmarkCheck className="h-4 w-4" />
            <span>{PRESETS_COPY.title}</span>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            {PRESETS_COPY.description}
          </p>
          <div className="mt-5">
            <Link href="/calculator">
              <Button variant="outline" size="sm" className="min-h-[44px] gap-2">
                <Calculator className="h-4 w-4" />
                <span>{PRESETS_COPY.ctaLabel}</span>
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </RoleGuard>
  );
}
