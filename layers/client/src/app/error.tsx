"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global Error Boundary caught error:", error);
  }, [error]);

  return (
    <div className="workbench-reveal flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
        {ERROR_PAGES_COPY.e500.title}
      </h2>
      <p className="mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
        {error.message || ERROR_PAGES_COPY.e500.descriptionFallback}
      </p>
      <Button
        onClick={reset}
        className="mt-6 min-h-[44px] gap-2"
        variant="outline"
        size="sm"
      >
        <RotateCcw className="h-4 w-4" />
        {ERROR_PAGES_COPY.e500.retryLabel}
      </Button>
    </div>
  );
}
