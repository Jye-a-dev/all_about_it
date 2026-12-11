"use client";

import { useEffect, useState, type RefObject } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP);
}

export const WORKBENCH_EASE = "power3.out";
export const WORKBENCH_DRAWER_EASE = "power4.out";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Staggers matching elements inside a scoped container on mount or dependency change.
 * Animates only GPU-composited properties (opacity, transform) and respects reduced motion.
 */
export function useWorkbenchStagger(
  scopeRef: RefObject<HTMLElement | null>,
  selector: string,
  dependencies: unknown[] = []
): void {
  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root || prefersReducedMotion()) return;

      const targets = root.querySelectorAll<HTMLElement>(selector);
      if (targets.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(targets, {
          opacity: 0,
          y: 10,
          duration: 0.28,
          stagger: 0.035,
          ease: WORKBENCH_EASE,
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: scopeRef, dependencies, revertOnUpdate: true }
  );
}

/**
 * Counts up a numeric KPI from 0 to `target` over `durationSec` using GSAP.
 * Falls back immediately to `target` when prefers-reduced-motion is enabled.
 */
export function useKpiCountUp(target: number, durationSec = 0.6): number {
  const [animatedValue, setAnimatedValue] = useState<number>(0);

  useEffect(() => {
    if (prefersReducedMotion() || target <= 0) {
      return;
    }

    const counter = { value: 0 };
    const tween = gsap.to(counter, {
      value: target,
      duration: durationSec,
      ease: WORKBENCH_EASE,
      onUpdate: () => {
        setAnimatedValue(Math.round(counter.value));
      },
      onComplete: () => {
        setAnimatedValue(target);
      },
    });

    return () => {
      tween.kill();
    };
  }, [target, durationSec]);

  if (prefersReducedMotion() || target <= 0) {
    return target;
  }

  return animatedValue;
}
