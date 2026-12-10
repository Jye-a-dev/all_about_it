"use client";

import { useEffect, useState, type ReactNode } from "react";

export function isDevToolsGuardEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEVTOOLS_GUARD === "true";
}

function isDevToolsShortcut(event: KeyboardEvent): {
  blocked: boolean;
  triggersGuard: boolean;
} {
  if (typeof event.key !== "string" || !event.key) {
    return { blocked: false, triggersGuard: false };
  }

  const key = event.key.toUpperCase();
  const hasCtrlOrMeta = event.ctrlKey || event.metaKey;

  if (event.key === "F12") {
    return { blocked: true, triggersGuard: true };
  }

  // Ctrl+Shift+I / J / C (Windows/Linux) or Cmd+Option+I / J / C (macOS)
  if (
    hasCtrlOrMeta &&
    (event.shiftKey || event.altKey) &&
    (key === "I" || key === "J" || key === "C")
  ) {
    return { blocked: true, triggersGuard: true };
  }

  // View Source: Ctrl+U / Cmd+U
  if (hasCtrlOrMeta && key === "U") {
    return { blocked: true, triggersGuard: false };
  }

  return { blocked: false, triggersGuard: false };
}

export function DevToolsGuard({ children }: { children: ReactNode }) {
  const enabled = isDevToolsGuardEnabled();
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const triggerGuard = () => {
      setDetected(true);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (typeof event.key !== "string" || !event.key) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditableTarget =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (isEditableTarget) {
        const upperKey = event.key.toUpperCase();
        const isBasicInputShortcut =
          upperKey === "BACKSPACE" ||
          upperKey === "ENTER" ||
          ((event.ctrlKey || event.metaKey) &&
            !event.shiftKey &&
            !event.altKey &&
            (upperKey === "A" ||
              upperKey === "C" ||
              upperKey === "V" ||
              upperKey === "X"));
        if (isBasicInputShortcut) {
          return;
        }
      }

      const { blocked, triggersGuard } = isDevToolsShortcut(event);
      if (blocked) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (triggersGuard) {
        triggerGuard();
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("contextmenu", onContextMenu, { capture: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("contextmenu", onContextMenu, {
        capture: true,
      });
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !detected || typeof document === "undefined") return;
    const prevVisibility = document.documentElement.style.visibility;
    document.documentElement.style.visibility = "hidden";
    return () => {
      document.documentElement.style.visibility = prevVisibility;
    };
  }, [enabled, detected]);

  if (enabled && detected) {
    return (
      <div
        data-testid="devtools-guard-curtain"
        aria-hidden="true"
        className="fixed inset-0 z-[99999] bg-zinc-950"
      />
    );
  }

  return <>{children}</>;
}
