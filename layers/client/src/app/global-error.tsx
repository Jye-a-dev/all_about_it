"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Layers, RefreshCw } from "lucide-react";
import { APP_COPY, ERROR_PAGES_COPY } from "@/constants/copy";

const CHUNK_RELOAD_STORAGE_KEY = "allaboutit_chunk_reload_at";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const message = error.message || "";
    const isChunkErr =
      error.name === "ChunkLoadError" ||
      /Loading chunk .* failed|ChunkLoadError|Failed to fetch dynamically imported module/i.test(
        message
      );
    if (typeof window !== "undefined" && isChunkErr) {
      try {
        const lastReload = Number(
          window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || "0"
        );
        if (Date.now() - lastReload > 15000) {
          window.sessionStorage.setItem(
            CHUNK_RELOAD_STORAGE_KEY,
            String(Date.now())
          );
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage restrictions.
      }
    }
  }, [error]);
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900">
                <Layers className="h-3.5 w-3.5 text-zinc-800 dark:text-zinc-200" />
              </span>
              <span>{APP_COPY.brandName}</span>
              <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-normal text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                {APP_COPY.version}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              HTTP {ERROR_PAGES_COPY.e500.statusCode}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              {ERROR_PAGES_COPY.e500.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {ERROR_PAGES_COPY.e500.descriptionFallback}
            </p>
            {error.digest ? (
              <p className="mt-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                Digest: {error.digest}
              </p>
            ) : null}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{ERROR_PAGES_COPY.e500.retryLabel}</span>
              </button>
              <Link
                href="/"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                {ERROR_PAGES_COPY.e500.backHomeLabel}
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
