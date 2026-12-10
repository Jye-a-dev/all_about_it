"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Throttles pointer tracking via requestAnimationFrame and updates CSS custom
 * properties (--spot-x, --spot-y) directly on the target element without
 * triggering React state re-renders. Respects prefers-reduced-motion.
 */
export function useWorkbenchSpotlight<T extends HTMLElement>(): RefObject<T | null> {
  const elementRef = useRef<T | null>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || typeof window === "undefined") return;

    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let rafId: number | null = null;
    let nextX = 0;
    let nextY = 0;

    const flush = () => {
      rafId = null;
      el.style.setProperty("--spot-x", `${nextX}px`);
      el.style.setProperty("--spot-y", `${nextY}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      nextX = event.clientX - rect.left;
      nextY = event.clientY - rect.top;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return elementRef;
}
