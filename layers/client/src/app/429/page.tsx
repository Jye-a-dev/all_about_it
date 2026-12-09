"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";

function RateLimitContent() {
  const searchParams = useSearchParams();
  const retryAfterRaw = searchParams.get("retryAfter");
  const retryAfterSeconds =
    retryAfterRaw && Number.isFinite(Number(retryAfterRaw))
      ? Math.max(1, Math.round(Number(retryAfterRaw)))
      : null;

  return (
    <MinimalShell
      statusCode="429"
      title="Chạm giới hạn tần suất"
      description="Bạn đã gửi quá nhiều yêu cầu hoặc đạt giới hạn quota trong ngày. Hệ thống tạm dừng xử lý để bảo vệ tài nguyên."
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="font-mono tabular-nums">
            {retryAfterSeconds
              ? `Thời gian chờ đề nghị: ${retryAfterSeconds} giây`
              : "Vui lòng thử lại sau ít phút"}
          </span>
        </div>

        <Link href="/" className="block">
          <Button className="min-h-[44px] w-full gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span>Quay về Trang chủ</span>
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
        <MinimalShell statusCode="429" title="Chạm giới hạn tần suất">
          <div className="h-24 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <RateLimitContent />
    </Suspense>
  );
}
