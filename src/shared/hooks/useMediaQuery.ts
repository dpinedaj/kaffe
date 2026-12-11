import { useEffect, useState } from "react";

/** Tracks a CSS media query. False where matchMedia is unavailable. */
export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/** Tailwind `sm` and up: sheets become centered dialogs, Info becomes a popover. */
export const useIsWide = () => useMediaQuery("(min-width: 640px)");

/** Tailwind `lg` and up: the roast workspace shows the left panel beside a sticky chart stage. */
export const useIsLg = () => useMediaQuery("(min-width: 1024px)");
