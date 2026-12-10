import type { ReactNode } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import { APP_COPY } from "@/constants/copy";

export interface MinimalShellProps {
  statusCode?: string;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function MinimalShell({
  statusCode,
  title,
  description,
  children,
  maxWidthClass = "max-w-md",
}: MinimalShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:text-zinc-100 dark:focus-visible:ring-zinc-100"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900">
              <Layers className="h-3.5 w-3.5 text-zinc-800 dark:text-zinc-200" />
            </span>
            <span>{APP_COPY.brandName}</span>
            <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-normal text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              {APP_COPY.version}
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:text-zinc-400 dark:hover:text-zinc-100 dark:focus-visible:ring-zinc-100"
          >
            {APP_COPY.minimalShell.homeLink}
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div
          className={`w-full ${maxWidthClass} rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900`}
        >
          {statusCode ? (
            <div className="mb-3 inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              HTTP {statusCode}
            </div>
          ) : null}

          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {title}
          </h1>

          {description ? (
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {description}
            </p>
          ) : null}

          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
