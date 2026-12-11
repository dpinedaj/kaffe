import { BREW_METHODS } from "./brewCatalogue";
import type { JournalEntry } from "./journal";

/** Kaffe heuristic: "clearly" long or short is more than 20% and at least 20 s away from the recipe's brew time. */
export const DRAWDOWN_OFF_FRACTION = 0.2;
export const DRAWDOWN_OFF_MIN_S = 20;

/** Automatic or gravity-press "pour" methods whose draw time is not set by the grind in a hand pour-over sense. */
const SKIP = new Set(["batch", "phin"]);

export interface DrawdownHint {
  direction: "coarser" | "finer";
  actualS: number;
  expectedS: number;
}

/**
 * From the newest brew (list is newest first): when the scale timed a pour-over drawdown clearly longer than the
 * recipe's window, a click or two coarser; clearly shorter, finer. Pour-over only (immersion, espresso, cold brew,
 * hybrids and automatic brewers have no drawdown to read). A secondary hint, never applied on its own.
 */
export function drawdownHint(entries: readonly JournalEntry[]): DrawdownHint | null {
  const e = entries[0];
  if (!e?.actual || e.actual.drawdownS == null || !e.timeS || e.timeS <= 0) return null;
  if (SKIP.has(e.method) || BREW_METHODS.find((m) => m.id === e.method)?.family !== "pour") return null;
  const actualS = e.actual.timeS;
  const expectedS = e.timeS;
  const off = actualS - expectedS;
  if (Math.abs(off) < DRAWDOWN_OFF_MIN_S || Math.abs(off) <= expectedS * DRAWDOWN_OFF_FRACTION) return null;
  return { direction: off > 0 ? "coarser" : "finer", actualS, expectedS };
}
