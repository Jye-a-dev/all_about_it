"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Home, RefreshCw, RotateCcw } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";

const CHUNK_RELOAD_STORAGE_KEY = "allaboutit_chunk_reload_at";

function isChunkLoadError(error: Error): boolean {
  const message = error.message || "";
  return (
    error.name === "ChunkLoadError" ||
    /Loading chunk .* failed|ChunkLoadError|Failed to fetch dynamically imported module/i.test(
      message
    )
  );
}

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (error.digest) {
      console.error("Error boundary triggered:", error.digest);
    }
    if (typeof window !== "undefined" && isChunkLoadError(error)) {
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
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e500.statusCode}
      title={ERROR_PAGES_COPY.e500.title}
      description={ERROR_PAGES_COPY.e500.descriptionFallback}
    >
      <div className="space-y-4">
        {error.digest ? (
          <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            Mã tham chiếu: {error.digest}
          </p>
        ) : null}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            onClick={reset}
            className="min-h-11 flex-1 gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e500.retryLabel}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => window.location.reload()}
            className="min-h-11 flex-1 gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Tải lại trang</span>
          </Button>

          <Link href="/" className="flex-1">
            <Button variant="outline" className="min-h-11 w-full gap-2">
              <Home className="h-4 w-4" />
              <span>{ERROR_PAGES_COPY.e500.backHomeLabel}</span>
            </Button>
          </Link>
        </div>
      </div>
    </MinimalShell>
  );
}
