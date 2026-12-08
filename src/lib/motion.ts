import type { RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export { gsap, useGSAP };

/** Shared entrance easing, close to cubic-bezier(.2, .8, .2, 1). */
export const EASE = "power3.out";
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";

export function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Staggered entrance for every [data-rise] element inside `scope`.
 * Re-runs when `deps` change. Skipped entirely under reduced motion.
 */
export function useRise(scope: RefObject<HTMLElement>, deps: unknown[] = []) {
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from("[data-rise]", {
          y: 12,
          autoAlpha: 0,
          duration: 0.4,
          ease: EASE,
          stagger: 0.05,
          clearProps: "transform,opacity,visibility",
        });
      });
    },
    { scope, dependencies: deps, revertOnUpdate: true },
  );
}
