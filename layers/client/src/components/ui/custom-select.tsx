"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/utils/cn";

export interface CustomSelectOption {
  value: string;
  label: string;
  badge?: string;
  description?: string;
  group?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly CustomSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  emptyText?: string;
}

export function CustomSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Chọn một mục...",
  ariaLabel,
  searchPlaceholder = "Tìm kiếm...",
  searchable,
  disabled = false,
  className,
  triggerClassName,
  emptyText = "Không có lựa chọn phù hợp.",
}: CustomSelectProps) {
  const listboxId = useId();
  const generatedTriggerId = useId();
  const triggerId = id ?? generatedTriggerId;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const showSearch = searchable ?? options.length >= 6;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.badge ?? "").toLowerCase().includes(q) ||
        (opt.description ?? "").toLowerCase().includes(q)
    );
  }, [options, searchQuery]);

  const groupedSections = useMemo(() => {
    const groups: Array<{ group: string | null; items: CustomSelectOption[] }> =
      [];
    const groupMap = new Map<string | null, CustomSelectOption[]>();

    for (const opt of filteredOptions) {
      const key = opt.group ?? null;
      let list = groupMap.get(key);
      if (!list) {
        list = [];
        groupMap.set(key, list);
        groups.push({ group: key, items: list });
      }
      list.push(opt);
    }
    return groups;
  }, [filteredOptions]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && showSearch) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, showSearch]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!isOpen) {
      if (triggerRef.current && typeof window !== "undefined") {
        const rect = triggerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenUpward(spaceBelow < 280 && rect.top > 280);
      }
      setSearchQuery("");
      const selectedIdx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const handleSelect = useCallback(
    (option: CustomSelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      setIsOpen(false);
      setSearchQuery("");
      if (typeof document !== "undefined") {
        const el = document.getElementById(triggerId);
        if (el instanceof HTMLElement) el.focus();
      }
    },
    [onChange, triggerId]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    if (event.key === "Escape") {
      if (isOpen) {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
      return;
    }

    if (!isOpen) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        toggleOpen();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) {
        handleSelect(target);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className={cn("relative w-full", className)}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={toggleOpen}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-white/80 px-3 text-left text-xs text-zinc-900 transition-colors hover:border-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-100 dark:hover:border-zinc-500 dark:focus-visible:ring-zinc-100/30",
          triggerClassName
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={cn(
              "truncate font-medium",
              !selectedOption && "text-zinc-500 dark:text-zinc-400"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge ? (
            <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {selectedOption.badge}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen ? (
        <div
          className={cn(
            "workbench-panel-in absolute left-0 z-50 w-full min-w-55 rounded-xl border border-zinc-200/90 bg-white/95 p-1.5 shadow-xl shadow-black/15 backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-950/95 dark:shadow-black/40",
            openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
          )}
        >
          {showSearch ? (
            <div className="relative mb-1.5 px-0.5">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 w-full rounded-lg border border-zinc-200 bg-zinc-50 pr-7 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-600"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery("");
                    setHighlightedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute top-1.5 right-2 flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          ) : null}

          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5"
          >
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                {emptyText}
              </p>
            ) : (
              groupedSections.map((section) => (
                <div key={section.group ?? "__default"}>
                  {section.group ? (
                    <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {section.group}
                    </p>
                  ) : null}
                  {section.items.map((opt) => {
                    const flatIndex = filteredOptions.indexOf(opt);
                    const isSelected = opt.value === value;
                    const isHighlighted = flatIndex === highlightedIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => setHighlightedIndex(flatIndex)}
                        onClick={() => handleSelect(opt)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors",
                          opt.disabled && "cursor-not-allowed opacity-50",
                          isSelected
                            ? "bg-zinc-100 font-semibold text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50"
                            : isHighlighted
                              ? "bg-zinc-100/80 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              : "text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate">{opt.label}</span>
                            {opt.badge ? (
                              <span className="shrink-0 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                                {opt.badge}
                              </span>
                            ) : null}
                          </div>
                          {opt.description ? (
                            <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {opt.description}
                            </p>
                          ) : null}
                        </div>

                        {isSelected ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
