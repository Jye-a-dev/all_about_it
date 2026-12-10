"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Search, Shield, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLES, type Role } from "@/config/rbac.config";
import { ADMIN_COPY } from "@/constants/copy";
import { useDebounce } from "@/hooks/useDebounce";
import { fetchAdminUsers, updateAdminUserRole } from "@/lib/admin-api";
import type { AdminUserRecord, PaginatedAdminUsersResult } from "@/types/admin";

export default function AdminUsersPage() {
  const [data, setData] = useState<PaginatedAdminUsersResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 250);
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [page, setPage] = useState(1);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AdminUserRecord;
    nextRole: Role;
  } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAdminUsers({
        page,
        limit: 20,
        role: roleFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setData(res);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : ADMIN_COPY.users.loadErrorFallback
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, roleFilter, debouncedSearch]);

  useEffect(() => {
    let active = true;
    fetchAdminUsers({
      page,
      limit: 20,
      role: roleFilter || undefined,
      search: debouncedSearch || undefined,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.users.loadErrorFallback
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, roleFilter, debouncedSearch]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    const { user: targetUser, nextRole } = pendingRoleChange;
    setUpdatingId(targetUser.id);
    setActionFeedback(null);
    try {
      const updated = await updateAdminUserRole(targetUser.id, nextRole);
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((u) => (u.id === targetUser.id ? updated : u)),
            }
          : prev
      );
      setActionFeedback({
        type: "success",
        message: ADMIN_COPY.users.roleUpdateSuccess,
      });
    } catch (err) {
      setActionFeedback({
        type: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : ADMIN_COPY.users.roleUpdateErrorFallback,
      });
    } finally {
      setUpdatingId(null);
      setPendingRoleChange(null);
    }
  };

  const items = data?.items ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <section className="workbench-reveal rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {ADMIN_COPY.users.badge}
            </p>
            <div className="mt-2 flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              <Users className="h-5 w-5" />
              <h2>{ADMIN_COPY.users.title}</h2>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.users.subtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadUsers()}
            disabled={isLoading}
            className="min-h-11 shrink-0 gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{ADMIN_COPY.common.refreshLabel}</span>
          </Button>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder={ADMIN_COPY.users.searchPlaceholder}
              aria-label={ADMIN_COPY.users.searchAriaLabel}
              className="pl-9"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as Role | "");
              setPage(1);
            }}
            aria-label={ADMIN_COPY.users.tableHeaders.role}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="">{ADMIN_COPY.users.roleAllLabel}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </section>

      {actionFeedback ? (
        <div
          role={actionFeedback.type === "error" ? "alert" : "status"}
          className={
            actionFeedback.type === "error"
              ? "rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {actionFeedback.message}
        </div>
      ) : null}

      {isLoading ? (
        <div
          aria-label={ADMIN_COPY.users.loadingAriaLabel}
          className="space-y-2"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/60"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/60 dark:bg-red-950/30"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                {ADMIN_COPY.users.loadErrorTitle}
              </h3>
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadUsers()}
                className="mt-3 min-h-11 gap-2"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{ADMIN_COPY.common.retryLabel}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {ADMIN_COPY.users.emptyTitle}
          </h3>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            {ADMIN_COPY.users.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.users.tableHeaders.user}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.users.tableHeaders.email}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.users.tableHeaders.role}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.users.tableHeaders.activity}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {ADMIN_COPY.users.tableHeaders.createdAt}
                  </th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {ADMIN_COPY.users.tableHeaders.updateRole}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {items.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/60"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {user.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.avatarUrl}
                            alt={user.username}
                            className="h-7 w-7 rounded-full border border-zinc-200 object-cover dark:border-zinc-700"
                          />
                        ) : (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 font-mono text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                            {user.username.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {user.username}
                          </p>
                          {user.githubId ? (
                            <p className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              GH #{user.githubId}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {user.email ?? ADMIN_COPY.common.emptyValue}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {user.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                      {user._count?.presets ?? 0} {ADMIN_COPY.users.presetsUnit}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                      {new Date(user.createdAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        aria-label={`${ADMIN_COPY.users.tableHeaders.updateRole} ${user.username}`}
                        value={user.role}
                        disabled={updatingId === user.id}
                        onChange={(e) => {
                          const nextRole = e.target.value as Role;
                          if (nextRole !== user.role) {
                            setActionFeedback(null);
                            setPendingRoleChange({ user, nextRole });
                          }
                        }}
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {updatingId === user.id && r === user.role
                              ? ADMIN_COPY.users.updatingLabel
                              : r}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400">
                {ADMIN_COPY.common.pagePrefix} {meta.page} / {meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-9.5"
                >
                  {ADMIN_COPY.common.prevPage}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-9.5"
                >
                  {ADMIN_COPY.common.nextPage}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {pendingRoleChange ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={ADMIN_COPY.users.confirmModal.title}
        >
          <div className="workbench-panel-in w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                <Shield className="h-4 w-4" />
                <h3 className="text-base font-semibold">
                  {ADMIN_COPY.users.confirmModal.title}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPendingRoleChange(null)}
                aria-label={ADMIN_COPY.users.confirmModal.closeAriaLabel}
                className="min-h-[44px] min-w-[44px] p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
              {ADMIN_COPY.users.confirmModal.descriptionPrefix}{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {pendingRoleChange.user.username}
              </strong>{" "}
              {ADMIN_COPY.users.confirmModal.descriptionMid}{" "}
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                {pendingRoleChange.user.role}
              </span>{" "}
              {ADMIN_COPY.users.confirmModal.descriptionSuffix}{" "}
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                {pendingRoleChange.nextRole}
              </span>
              ?
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingRoleChange(null)}
                disabled={updatingId !== null}
                className="min-h-[44px]"
              >
                {ADMIN_COPY.users.confirmModal.cancelLabel}
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => void handleConfirmRoleChange()}
                disabled={updatingId !== null}
                className="min-h-[44px]"
              >
                {updatingId !== null
                  ? ADMIN_COPY.users.confirmModal.submittingLabel
                  : ADMIN_COPY.users.confirmModal.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
