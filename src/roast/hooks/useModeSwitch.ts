import { useCallback, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import type { RoastRoute } from "../lib/roastRoute";

/** Window scroll position remembered per mode, restored when the mode comes back. */
export function createScrollMemory() {
  const mem = new Map<RoastRoute, number>();
  return {
    save(route: RoastRoute, y: number) {
      mem.set(route, Math.max(0, Math.round(y)));
    },
    get(route: RoastRoute): number {
      return mem.get(route) ?? 0;
    },
  };
}

/** Pure guard for a switch request: same route is a no-op. (S3 adds the running-roast rules here.) */
export function resolveSwitch(current: RoastRoute, requested: RoastRoute): RoastRoute | null {
  return requested === current ? null : requested;
}

type VT = { startViewTransition?: (cb: () => void) => unknown };

/**
 * Mode switching that keeps the frame still: remembers scroll per mode, runs the change inside a View Transition when
 * the browser has them (content cross-fades, the named frame parts stay put) and falls back to a plain state change.
 */
export function useModeSwitch(route: RoastRoute, setRoute: (r: RoastRoute) => void) {
  const memory = useRef(createScrollMemory());
  const from = useRef(route);
  /** The last real mode (the Library is a layer over a mode, so the scroll belongs to the mode beneath). */
  const base = useRef<RoastRoute>(route === "library" ? "plan" : route);

  const go = useCallback(
    (next: RoastRoute) => {
      const target = resolveSwitch(from.current, next);
      if (!target) return;
      if (target !== "library") memory.current.save(base.current, window.scrollY);
      const doc = document as Document & VT;
      const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      // The Library is a layer with its own motion: a View Transition would paint the named panels over it and the header.
      const layer = target === "library" || from.current === "library";
      if (doc.startViewTransition && !reduce && !layer) doc.startViewTransition(() => flushSync(() => setRoute(target)));
      else setRoute(target);
    },
    [setRoute],
  );

  useLayoutEffect(() => {
    if (from.current !== route) {
      from.current = route;
      if (route === "library") return;
      const changedMode = route !== base.current;
      base.current = route;
      if (changedMode) window.scrollTo({ top: memory.current.get(route) });
    }
  }, [route]);

  return go;
}
