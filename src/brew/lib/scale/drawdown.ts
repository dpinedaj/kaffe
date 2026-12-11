import type { BrewMethodInfo } from "../brewCatalogue";
import type { JournalActual } from "../journal";

/** One scale reading on the brew clock. */
export interface TraceSample {
  /** Seconds since the timer started. */
  tS: number;
  /** Grams on the scale. */
  g: number;
}

/** Kaffe heuristic: the drawdown is over once the scale is falling by less than this many g/s ... */
export const DRAWDOWN_FLOW_GPS = 0.3;
/** ... for this many seconds in a row, after it was seen falling. */
export const DRAWDOWN_HOLD_S = 3;
/** Kaffe heuristic: the weight must drop at least this far below its peak after the last pour to count as a drawdown seen. */
export const DRAWDOWN_MIN_FALL_G = 2;
/** Flow is the weight change over this window: at 0.1 g resolution one count is 0.07 g/s, well under the threshold. */
const RATE_WINDOW_S = 1.5;
/** A gap this long between readings (a Bluetooth stall) restarts the quiet stretch. */
const MAX_GAP_S = 2;
/** Less water than this on the scale and there was no brew to time. */
const MIN_WATER_G = 10;

/**
 * Seconds (since the start) at which the drawdown ended, or null. Only the dripper-alone-on-the-scale setup shows one:
 * after `afterS` (the last pour's scheduled end) the weight has to fall measurably (at least 2 g below its peak) as the
 * bed drains; the drawdown ends where it stops falling (under 0.3 g/s) for 3 s in a row. With the brewer and server both on the
 * scale the weight stays flat after the last pour, so nothing is detected (null) and the tap in the timer is the way.
 */
export function detectDrawdown(trace: readonly TraceSample[], afterS: number): number | null {
  if (!trace.length || Math.max(...trace.map((s) => s.g)) < MIN_WATER_G) return null;
  let j = 0;
  let peak = -Infinity;
  let fell = false;
  let quietFrom: number | null = null;
  for (let i = 1; i < trace.length; i++) {
    const cur = trace[i];
    if (cur.tS - trace[i - 1].tS > MAX_GAP_S) quietFrom = null;
    while (j < i - 1 && trace[j + 1].tS <= cur.tS - RATE_WINDOW_S) j++;
    if (cur.tS < afterS) continue;
    peak = Math.max(peak, cur.g);
    if (!fell && cur.g <= peak - DRAWDOWN_MIN_FALL_G) fell = true;
    const span = cur.tS - trace[j].tS;
    if (!fell || span < RATE_WINDOW_S * 0.6) continue;
    const fall = (trace[j].g - cur.g) / span;
    if (fall >= DRAWDOWN_FLOW_GPS) {
      quietFrom = null;
      continue;
    }
    if (quietFrom == null) quietFrom = cur.tS;
    if (cur.tS - quietFrom >= DRAWDOWN_HOLD_S) return quietFrom;
  }
  return null;
}

/** Only brews where water is poured then drains by itself have a drawdown to time. */
export function hasDrawdown(family: BrewMethodInfo["family"]): boolean {
  return family === "pour" || family === "hybrid";
}

/**
 * What the scale saw: the dose (weighed, else the recipe's), the water that ended up on it, the ratio and the time.
 * `elapsedS` is the timer reading when the brew was closed; `lastPourEndS` the last pour's scheduled end; `tappedS` the
 * timer reading when "Drawdown done" was tapped (wins over detection).
 * Undefined when the trace holds no brew.
 */
export function actualFromTrace(
  trace: readonly TraceSample[],
  o: { doseG: number; family: BrewMethodInfo["family"]; lastPourEndS: number; elapsedS: number; tappedS?: number | null },
): JournalActual | undefined {
  const peak = trace.length ? Math.max(...trace.map((s) => s.g)) : 0;
  if (peak < MIN_WATER_G || !(o.doseG > 0)) return undefined;
  const waterG = Math.round(peak * 10) / 10;
  const end = !hasDrawdown(o.family)
    ? null
    : o.tappedS != null && o.tappedS >= o.lastPourEndS
      ? o.tappedS
      : detectDrawdown(trace, o.lastPourEndS);
  const out: JournalActual = {
    doseG: Math.round(o.doseG * 10) / 10,
    waterG,
    ratio: Math.round((waterG / o.doseG) * 10) / 10,
    timeS: Math.round(end ?? o.elapsedS),
  };
  if (end != null) out.drawdownS = Math.max(0, Math.round(end - o.lastPourEndS));
  return out;
}
