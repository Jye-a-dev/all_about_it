"use client";

import { useEffect, useState, type ReactNode } from "react";

const DIMENSION_DELTA_THRESHOLD = 160;
const DIMENSION_POLL_INTERVAL_MS = 1000;

export function isDevToolsGuardEnabled(): boolean {
  const override = process.env.NEXT_PUBLIC_DEVTOOLS_GUARD;
  if (override === "true") return true;
  if (override === "false") return false;
  return process.env.NODE_ENV === "production";
}

function hasSuspiciousViewportDelta(): boolean {
  if (typeof window === "undefined") return false;
  if (window.outerWidth <= 0 || window.outerHeight <= 0) return false;
  const widthDelta = window.outerWidth - window.innerWidth;
  const heightDelta = window.outerHeight - window.innerHeight;
  return (
    widthDelta > DIMENSION_DELTA_THRESHOLD ||
    heightDelta > DIMENSION_DELTA_THRESHOLD
  );
}

function isDevToolsShortcut(event: KeyboardEvent): {
  blocked: boolean;
  triggersGuard: boolean;
} {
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

    if (hasSuspiciousViewportDelta()) {
      triggerGuard();
    }

    const onResize = () => {
      if (hasSuspiciousViewportDelta()) {
        triggerGuard();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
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

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("contextmenu", onContextMenu, { capture: true });

    const intervalId = window.setInterval(() => {
      if (hasSuspiciousViewportDelta()) {
        triggerGuard();
      }
    }, DIMENSION_POLL_INTERVAL_MS);

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("contextmenu", onContextMenu, {
        capture: true,
      });
      window.clearInterval(intervalId);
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
