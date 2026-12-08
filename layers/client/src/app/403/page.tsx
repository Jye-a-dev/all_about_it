"use client";

import Link from "next/link";
import { ArrowLeft, ShieldX } from "lucide-react";
import { usePermission } from "@/hooks/use-permission";
import { Button } from "@/components/ui/button";

export default function ForbiddenPage() {
  const { role } = usePermission();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
          <ShieldX className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          403 &mdash; Không đủ quyền truy cập
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Tài khoản hiện tại có role{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
            {role}
          </code>{" "}
          và không được phép truy cập tài nguyên này.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/">
            <Button className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              <span>Quay về Trang chủ</span>
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
