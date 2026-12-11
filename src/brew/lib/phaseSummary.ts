/** One-line summaries for the brew page's collapsed phases. Pure: the page passes already-translated parts. */

const join = (parts: (string | undefined | false | null)[]) => parts.filter((p): p is string => Boolean(p)).join(" · ");

/** Coffee phase: what is in the bag, e.g. "Ethiopia Guji · washed · light". */
export function coffeeSummary(p: {
  name?: string;
  variety?: string;
  process?: string;
  roast?: string;
  /** Days since roast. */
  days?: number;
}): string {
  return join([p.name, p.variety, p.process, p.roast, p.days != null && `${p.days} d`]);
}

/** Kitchen phase: grinder, dose, water and altitude, e.g. "Comandante · 18 g · water: not sure · 1800 m". */
export function kitchenSummary(p: { grinder?: string; doseG?: number; water?: string; altitudeM?: number }): string {
  const alt = p.altitudeM != null && Number.isFinite(p.altitudeM) ? `${Math.round(p.altitudeM)} m` : undefined;
  return join([p.grinder, p.doseG != null && `${p.doseG} g`, p.water, alt]);
}

/** Cup phase: dose, ratio and the yield in the cup, e.g. "18 g · 1:16 · 272 g in cup". */
export function cupSummary(p: { doseG: number; ratio: string; cupG: number; cupWord: string }): string {
  return join([`${p.doseG} g`, p.ratio, `${Math.round(p.cupG)} g ${p.cupWord}`]);
}

/** Kettle temperature without a trailing ".0": 96 or 93.5. */
export function degrees(c: number): string {
  return `${Math.round(c * 10) / 10} °C`;
}

/** m:ss for a number of seconds. */
export function clock(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Steps row: "7 steps · 3:30" (the word comes from the caller's translation). */
export function stepsSummary(count: number, totalS: number, word: string): string {
  return `${count} ${word} · ${clock(totalS)}`;
}
