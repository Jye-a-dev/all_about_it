"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen, LayoutDashboard, ShieldX } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";
import { usePermission } from "@/hooks/use-permission";

export default function ForbiddenPage() {
  const { role, isAuthenticated } = usePermission();

  return (
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e403.statusCode}
      title={ERROR_PAGES_COPY.e403.title}
      description={ERROR_PAGES_COPY.e403.description}
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <ShieldX className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>
            {ERROR_PAGES_COPY.e403.currentRoleLabel}{" "}
            <code className="rounded bg-zinc-200 px-1.5 py-0.5 font-mono font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
              {role}
            </code>
          </span>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link href="/" className="flex-1">
            <Button className="min-h-11 w-full gap-2">
              <ArrowLeft className="h-4 w-4" />
              <span>{ERROR_PAGES_COPY.e403.backHomeLabel}</span>
            </Button>
          </Link>

          <Link
            href={isAuthenticated ? "/user" : "/programing_language"}
            className="flex-1"
          >
            <Button variant="outline" className="min-h-11 w-full gap-2">
              {isAuthenticated ? (
                <LayoutDashboard className="h-4 w-4" />
              ) : (
                <BookOpen className="h-4 w-4" />
              )}
              <span>
                {isAuthenticated
                  ? ERROR_PAGES_COPY.e403.workspaceLabel
                  : ERROR_PAGES_COPY.e403.skillTreeLabel}
              </span>
            </Button>
          </Link>
        </div>
      </div>
    </MinimalShell>
  );
}
