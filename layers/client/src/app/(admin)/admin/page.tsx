"use client";

import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";

export default function AdminDashboardPage() {
  const { user, role } = useAuth();

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <ShieldCheck className="h-3.5 w-3.5" />
        <span>ADMIN Role Verified</span>
      </div>
      <h1 className="mt-4 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
        Admin Dashboard
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Tài khoản <strong>{user?.username ?? "admin"}</strong> đang truy cập
        không gian quản trị với quyền <code>{role}</code>. Khung sẵn sàng cho
        T-016.
      </p>
    </div>
  );
}
