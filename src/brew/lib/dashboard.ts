import type { BrewStep } from "./brewCatalogue";

/** One pour on the ratio bar: the step it belongs to, the scale reading it ends at and the water it adds. */
export interface PourBar {
  key: string;
  title: string;
  /** Cumulative grams on the scale when the pour ends. */
  toG: number;
  /** Grams this pour adds. */
  deltaG: number;
}

/** The pours of a recipe, in order, from the steps that carry a scale reading. Steps that add no water are skipped. */
export function pourBars(steps: BrewStep[]): PourBar[] {
  const out: PourBar[] = [];
  let prev = 0;
  for (const s of steps) {
    if (s.toG == null || !Number.isFinite(s.toG) || s.toG <= prev + 0.01) continue;
    out.push({ key: `${s.at}-${s.title}`, title: s.title, toG: s.toG, deltaG: s.toG - prev });
    prev = s.toG;
  }
  return out;
}

export interface WeekDay {
  /** Local date, YYYY-MM-DD. */
  key: string;
  date: Date;
  /** Brews logged that day. */
  count: number;
  today: boolean;
}

function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The seven days (Monday first) of the week that holds `now`, with how many brews the journal logged on each. */
export function weekStrip(entries: { at: string }[], now: Date): WeekDay[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const d = new Date(e.at);
    if (Number.isNaN(d.getTime())) continue;
    const k = dayKey(d);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const today = dayKey(now);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(date);
    return { key, date, count: counts.get(key) ?? 0, today: key === today };
  });
}
