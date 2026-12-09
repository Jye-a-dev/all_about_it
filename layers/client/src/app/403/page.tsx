"use client";

import Link from "next/link";
import { ArrowLeft, ShieldX } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/use-permission";

export default function ForbiddenPage() {
  const { role } = usePermission();

  return (
    <MinimalShell
      statusCode="403"
      title="Không đủ quyền truy cập"
      description="Tài khoản hiện tại không có quyền mở tài nguyên quản trị hoặc tính năng này."
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <ShieldX className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>
            Role hiện tại:{" "}
            <code className="rounded bg-zinc-200 px-1.5 py-0.5 font-mono font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
              {role}
            </code>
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
