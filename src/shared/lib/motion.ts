/** True when the user asked the OS/browser for less motion. Safe outside a browser (returns false). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Scroll behavior for scrollIntoView/scrollTo: instant under reduced motion, smooth otherwise. */
export function smoothBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}
