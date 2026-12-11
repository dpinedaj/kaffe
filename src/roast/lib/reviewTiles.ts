import { formatClock } from "./curve";
import type { OverlayTrackSummary } from "./overlay";

type Stats = OverlayTrackSummary["stats"];

/** "5:26 → 5:41 (+15 s)" when both sides are known, otherwise just the one value (or an em dash). */
export function plannedVsActual(planned: number | null, actual: number | null, fmt: (v: number) => string, delta: (d: number) => string): string {
  if (planned != null && actual != null) return `${fmt(planned)} → ${fmt(actual)} (${delta(actual - planned)})`;
  const one = actual ?? planned;
  return one != null ? fmt(one) : "—";
}

const sign = (d: number) => (d >= 0 ? "+" : "−");
const secs = (d: number) => `${sign(d)}${Math.round(Math.abs(d))} s`;
const degs = (d: number) => `${sign(d)}${Math.abs(d).toFixed(1)} °C`;
const pts = (d: number) => `${sign(d)}${Math.abs(d * 100).toFixed(1)} pt`;

/**
 * Review strip: planned (first design track) against actual (first log). With only one of them, that one's values.
 * Labels come from the caller (translated).
 */
export function reviewTiles(
  planned: Stats | null,
  actual: Stats | null,
  labels: { fc: string; drop: string; total: string; dtr: string },
): [string, string][] {
  const p = planned;
  const a = actual;
  return [
    [labels.fc, plannedVsActual(p?.fcS ?? null, a?.fcS ?? null, formatClock, secs)],
    [labels.drop, plannedVsActual(p?.dropC ?? null, a?.dropC ?? null, (v) => `${v.toFixed(1)} °C`, degs)],
    [labels.total, plannedVsActual(p?.durationS ?? null, a?.durationS ?? null, formatClock, secs)],
    [labels.dtr, plannedVsActual(p?.dtr ?? null, a?.dtr ?? null, (v) => `${(v * 100).toFixed(1)}%`, pts)],
  ];
}
