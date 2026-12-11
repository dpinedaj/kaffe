/** The "After brew" sheet: which tab opens, and how long the Rate action stays on the Start bar. */

export type AfterTab = "taste" | "extract";

/** Rate prompts fade after this long (from the brew's finish). */
export const RATE_WINDOW_MS = 12 * 60 * 60 * 1000;

const TAB_KEY = "kaffe.brew.afterTab";
const RATE_KEY = "kaffe.brew.rate";

/** Taste by default; the last-used tab once the refractometer has been used before. */
export function pickAfterTab(stored: string | null | undefined, extractHistoryCount: number): AfterTab {
  return extractHistoryCount > 0 && (stored === "taste" || stored === "extract") ? stored : "taste";
}

export function loadAfterTab(extractHistoryCount: number): AfterTab {
  try {
    return pickAfterTab(typeof localStorage === "undefined" ? null : localStorage.getItem(TAB_KEY), extractHistoryCount);
  } catch {
    return "taste";
  }
}

export function saveAfterTab(tab: AfterTab): void {
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    /* private mode */
  }
}

/** A finished brew waiting to be rated. `done` once the cup was saved or the prompt dismissed. */
export interface PendingRate {
  /** ISO time the brew finished (the journal entry's `at`). */
  at: string;
  lot?: string;
  done?: boolean;
}

export function ratePending(p: PendingRate | null | undefined, now = new Date()): boolean {
  if (!p || p.done) return false;
  const age = now.getTime() - Date.parse(p.at);
  return Number.isFinite(age) && age >= 0 && age <= RATE_WINDOW_MS;
}

export function loadPendingRate(): PendingRate | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(RATE_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<PendingRate>) : null;
    if (!p || typeof p.at !== "string" || Number.isNaN(Date.parse(p.at))) return null;
    return { at: p.at, lot: typeof p.lot === "string" ? p.lot : undefined, done: p.done === true };
  } catch {
    return null;
  }
}

export function savePendingRate(p: PendingRate | null): void {
  try {
    if (p) localStorage.setItem(RATE_KEY, JSON.stringify(p));
    else localStorage.removeItem(RATE_KEY);
  } catch {
    /* private mode */
  }
}
