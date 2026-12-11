/** One-line summaries for the collapsed Studio phases on phones. Pure: callers pass already-translated labels. */

type Part = string | number | false | null | undefined;

export function joinSummary(parts: Part[]): string {
  return parts
    .filter((p): p is string | number => p !== false && p != null && String(p).trim() !== "")
    .join(" · ");
}

/** "Colombia — Antioquia / Eje C" -> "Colombia". */
export function shortOrigin(label: string): string {
  return label.split(/\s[—–-]\s/)[0].trim();
}

/** "Colombia · Castillo · washed · 1550 m" (an unknown variety is skipped). */
export function beanSummary(o: { origin: string; variety?: string; process: string; altitudeM?: number }): string {
  return joinSummary([
    shortOrigin(o.origin),
    o.variety,
    o.process.toLowerCase(),
    o.altitudeM != null && o.altitudeM > 0 ? `${Math.round(o.altitudeM)} m` : null,
  ]);
}

/** "Light · L1.6 · FC 205 °C · Rest". */
export function roastSummary(o: { style: string; level: number; fcTemp: number; plan: string }): string {
  return joinSummary([o.style, `L${o.level.toFixed(1)}`, `FC ${Math.round(o.fcTemp)} °C`, o.plan]);
}

/** "Sweet, Clean · 2 zones". */
export function flavorSummary(o: { flavors: string[]; zones: string | null }): string {
  return joinSummary([o.flavors.join(", "), o.zones]);
}
