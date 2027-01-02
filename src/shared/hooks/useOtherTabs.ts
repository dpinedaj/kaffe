import { useEffect, useRef } from "react";

/**
 * Call `reload` when another tab changes the stored value under `key`, so that this tab's next save starts from it.
 * The browser never sends a tab its own writes. `reload` must only read: writing there would make two tabs answer
 * each other for ever.
 */
export function useOtherTabs(key: string, reload: () => void): void {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // A null key: the other tab cleared the whole storage.
      if (e.key === key || e.key === null) latest.current();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);
}

/**
 * Wait until this tab sees what other tabs saved while a `window.confirm` was on screen: right after the question,
 * storage still holds the old value, until the event loop has turned. Read the lists only after this.
 */
export const seeOtherTabs = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));
