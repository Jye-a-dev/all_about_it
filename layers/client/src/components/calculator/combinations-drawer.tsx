"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ValidatedCombination } from "@/types/calculator";
import { cn } from "@/utils/cn";

export interface CombinationsDrawerProps {
  isOpen: boolean;
  combinations: ValidatedCombination[];
  onClose: () => void;
  onApply: (combo: ValidatedCombination) => void;
}

export function CombinationsDrawer({
  isOpen,
  combinations,
  onClose,
  onApply,
}: CombinationsDrawerProps) {
  const [search, setSearch] = useState("");
  const [selectedField, setSelectedField] = useState<string>("ALL");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const fields = useMemo(() => {
    const set = new Set<string>();
    for (const c of combinations) {
      if (c.field?.trim()) set.add(c.field.trim());
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [combinations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinations.filter((combo) => {
      if (selectedField !== "ALL" && combo.field !== selectedField) {
        return false;
      }
      if (!q) return true;
      return (
        combo.name.toLowerCase().includes(q) ||
        combo.field.toLowerCase().includes(q) ||
        (combo.formula ?? "").toLowerCase().includes(q) ||
        (combo.explain ?? "").toLowerCase().includes(q)
      );
    });
  }, [combinations, selectedField, search]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="combinations-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="workbench-drawer-in flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Tổ hợp mẫu từ Registry</span>
            </div>
            <h2
              id="combinations-drawer-title"
              className="mt-1 text-lg font-bold text-zinc-950 dark:text-zinc-50"
            >
              Chọn nhanh Tổ hợp mẫu
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách tổ hợp mẫu"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-zinc-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên tổ hợp, lĩnh vực, công nghệ..."
              aria-label="Tìm kiếm tổ hợp mẫu"
              className="min-h-11 pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {fields.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setSelectedField(f)}
                className={cn(
                  "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
                  selectedField === f
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                )}
              >
                {f === "ALL" ? "Tất cả" : f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
              Không tìm thấy tổ hợp mẫu phù hợp.
            </p>
          ) : (
            filtered.map((combo, idx) => (
              <div
                key={`${combo.name}-${idx}`}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {combo.name}
                    </span>
                    <span className="rounded bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {combo.field}
                    </span>
                  </div>
                  {combo.formula ? (
                    <p className="mt-1 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {combo.formula}
                    </p>
                  ) : null}
                  {combo.explain ? (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {combo.explain}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onApply(combo);
                    onClose();
                  }}
                  className="min-h-10 w-full"
                >
                  Áp dụng tổ hợp
                </Button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
