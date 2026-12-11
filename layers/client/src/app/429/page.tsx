"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";

function RateLimitContent() {
  const searchParams = useSearchParams();
  const retryAfterRaw = searchParams.get("retryAfter");
  const initialSeconds =
    retryAfterRaw && Number.isFinite(Number(retryAfterRaw))
      ? Math.max(1, Math.round(Number(retryAfterRaw)))
      : null;

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    initialSeconds
  );

  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingSeconds]);

  return (
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e429.statusCode}
      title={ERROR_PAGES_COPY.e429.title}
      description={ERROR_PAGES_COPY.e429.description}
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="font-mono tabular-nums">
            {remainingSeconds !== null && remainingSeconds > 0
              ? `${ERROR_PAGES_COPY.e429.retryAfterPrefix} ${remainingSeconds} ${ERROR_PAGES_COPY.e429.retryAfterUnit}`
              : remainingSeconds === 0
                ? "Bạn có thể thử lại ngay bây giờ."
                : ERROR_PAGES_COPY.e429.retrySoon}
          </span>
        </div>

        <Link href="/" className="block">
          <Button className="min-h-11 w-full gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e429.backHomeLabel}</span>
          </Button>
        </Link>
      </div>
    </MinimalShell>
  );
}

export default function RateLimitPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell
          statusCode={ERROR_PAGES_COPY.e429.statusCode}
          title={ERROR_PAGES_COPY.e429.title}
        >
          <div className="h-24 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <RateLimitContent />
    </Suspense>
  );
}
