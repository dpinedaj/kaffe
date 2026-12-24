import { useEffect, useState } from "react";
import { keepScreenAwake } from "../../shared/lib/wakeLock";

/**
 * Battery guard. Both numbers are product choices, not coffee science: how long an untouched timer keeps
 * the screen on, and from which recipe length a running clock no longer counts as someone brewing.
 */
export const IDLE_RELEASE_MS = 10 * 60_000;
export const LONG_RECIPE_S = 30 * 60;

const USE_EVENTS = ["pointerdown", "touchend", "click", "keydown"] as const;

/**
 * The screen stays on while the brew timer is mounted. It is let go after `IDLE_RELEASE_MS` without a
 * touch or key when the clock is stopped, or when the recipe is longer than `LONG_RECIPE_S`.
 * A touch, a key, Start / Pause, or coming back to the page counts again from zero.
 */
export function useScreenAwake(running: boolean, totalS: number) {
  const guarded = !running || totalS > LONG_RECIPE_S;
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let id: number | undefined;
    const used = () => {
      window.clearTimeout(id);
      setIdle(false);
      if (guarded) id = window.setTimeout(() => setIdle(true), IDLE_RELEASE_MS);
    };
    const shown = () => {
      if (document.visibilityState === "visible") used();
    };
    used();
    document.addEventListener("visibilitychange", shown);
    for (const type of USE_EVENTS) window.addEventListener(type, used, true);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", shown);
      for (const type of USE_EVENTS) window.removeEventListener(type, used, true);
    };
  }, [guarded, running]);

  useEffect(() => (idle ? undefined : keepScreenAwake()), [idle]);
}
