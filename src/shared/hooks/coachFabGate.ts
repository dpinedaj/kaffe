import { useEffect, useSyncExternalStore } from "react";

/**
 * Screens that must not be covered by the floating coach button (the brew timer, a live roast) call
 * `useSuppressCoachFab(true)` while they are active. The button hides while any caller holds it.
 */
let holders = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function useSuppressCoachFab(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    holders += 1;
    notify();
    return () => {
      holders -= 1;
      notify();
    };
  }, [active]);
}

export function useCoachFabSuppressed(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => holders > 0,
    () => false,
  );
}
