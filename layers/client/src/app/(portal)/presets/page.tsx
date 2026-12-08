"use client";

import { BookmarkCheck } from "lucide-react";
import { RoleGuard } from "@/components/auth";

export default function PresetsPage() {
  return (
    <RoleGuard minRole="MEMBER" mode="redirect">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <BookmarkCheck className="h-4 w-4" />
            <span>My Presets</span>
          </div>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Không gian quản lý cấu hình Preset cá nhân (yêu cầu role{" "}
            <code>MEMBER</code> trở lên). Sẵn sàng tích hợp tính năng T-016.
          </p>
        </div>
      </section>
    </RoleGuard>
  );
}
