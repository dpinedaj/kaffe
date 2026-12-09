import { firstUpwardCrossing, KLOG_COL, type RoastLog } from "./klog";

/**
 * RoR event detectors on a .klog. All thresholds are Kaffe heuristics (not published constants);
 * the crash / flick concept is Rao, The Coffee Roaster's Companion (2014).
 */
/** Kaffe heuristic: ignore the charge transient before this time (s). */
export const ROR_EVENT_MIN_T = 60;
/** Kaffe heuristic: centred moving-average window on actual RoR (s). */
export const ROR_SMOOTH_WINDOW_S = 15;
/** Kaffe heuristic: yellow (start of surge search) on the mean probe (°C). */
export const ROR_YELLOW_TEMP = 150;
/** Kaffe heuristic: surge = smoothed RoR above the design RoR by at least this (°C/min)... */
export const SURGE_EXCESS = 10;
/** Kaffe heuristic: ...continuously for at least this long (s). */
export const SURGE_MIN_S = 10;
/** Kaffe heuristic: crash search window around the crack reference (s before / after). */
export const CRASH_WINDOW_BEFORE_S = 60;
export const CRASH_WINDOW_AFTER_S = 45;
/** Kaffe heuristic: crash = fall of at least this (°C/min) within CRASH_MAX_S... */
export const CRASH_DROP = 8;
export const CRASH_MAX_S = 30;
/** Kaffe heuristic: ...ending at or below this fraction of the peak, or below CRASH_FLOOR (°C/min). */
export const CRASH_FRACTION = 0.5;
export const CRASH_FLOOR = 2;
/**
 * Kaffe heuristic: flick = rise of at least this (°C/min, beyond the design rise) within FLICK_MAX_S
 * after the crash / crack. 4 flagged ordinary controller wobble on most Nano 7 logs; 8 keeps the clear ones.
 */
export const FLICK_RISE = 8;
/** Kaffe heuristic: a crash must also end at least this far (°C/min) below the design RoR. */
export const CRASH_BELOW_DESIGN = 3;
export const FLICK_MAX_S = 30;

export type RorEventKind = "surge" | "crash" | "flick";

export interface RorEvent {
  kind: RorEventKind;
  tStart: number;
  tEnd: number;
  /** Surge: peak excess over design; crash: drop; flick: rise (all °C/min). */
  magnitude: number;
  /** "marked" = logged first crack; "expected" = estimated from the profile's expect_fc crossing. */
  fcSource: "marked" | "expected" | null;
}

export function detectRorEvents(log: RoastLog): RorEvent[] {
  const rows = log.rows.filter(
    (r) => r[KLOG_COL.time] >= ROR_EVENT_MIN_T && r[KLOG_COL.time] <= log.roastEnd && r.length > KLOG_COL.powerKW,
  );
  if (rows.length < 3) return [];
  const t = rows.map((r) => r[KLOG_COL.time]);
  const raw = rows.map((r) => r[KLOG_COL.actualROR]);
  const half = ROR_SMOOTH_WINDOW_S / 2;
  const smooth = (v: number[]): number[] => {
    const out: number[] = [];
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < t.length; i++) {
      while (t[lo] < t[i] - half) lo++;
      while (hi < t.length && t[hi] <= t[i] + half) hi++;
      let sum = 0;
      for (let k = lo; k < hi; k++) sum += v[k];
      out.push(sum / (hi - lo));
    }
    return out;
  };
  const s = smooth(raw);
  const d = smooth(rows.map((r) => r[KLOG_COL.profileROR]));

  let fcRef: number | null = null;
  let fcSource: RorEvent["fcSource"] = null;
  if (log.firstCrack != null) {
    fcRef = log.firstCrack;
    fcSource = "marked";
  } else {
    const expected = parseFloat(log.header.expect_fc ?? "");
    if (Number.isFinite(expected) && expected > 0) {
      const x = firstUpwardCrossing(log.rows, KLOG_COL.meanTemp, expected);
      if (x != null) {
        fcRef = x;
        fcSource = "expected";
      }
    }
  }

  const events: RorEvent[] = [];

  // Surge: yellow -> crack (or roast end without a crack reference).
  const yellow = rows.find((r) => r[KLOG_COL.meanTemp] >= ROR_YELLOW_TEMP)?.[KLOG_COL.time];
  if (yellow != null) {
    const end = fcRef ?? log.roastEnd;
    let best: { tStart: number; tEnd: number; peak: number } | null = null;
    let run: { tStart: number; tEnd: number; peak: number } | null = null;
    const close = () => {
      if (run && run.tEnd - run.tStart >= SURGE_MIN_S && (!best || run.peak > best.peak)) best = run;
      run = null;
    };
    for (let i = 0; i < t.length; i++) {
      if (t[i] < yellow || t[i] > end) {
        close();
        continue;
      }
      const ex = s[i] - rows[i][KLOG_COL.profileROR];
      if (ex >= SURGE_EXCESS) {
        if (run) {
          run.tEnd = t[i];
          run.peak = Math.max(run.peak, ex);
        } else run = { tStart: t[i], tEnd: t[i], peak: ex };
      } else close();
    }
    close();
    const b = best as { tStart: number; tEnd: number; peak: number } | null;
    if (b) events.push({ kind: "surge", tStart: b.tStart, tEnd: b.tEnd, magnitude: b.peak, fcSource });
  }

  if (fcRef == null) return events;

  // Crash: largest fast fall in the window around the crack reference.
  let crash: RorEvent | null = null;
  const wLo = fcRef - CRASH_WINDOW_BEFORE_S;
  const wHi = fcRef + CRASH_WINDOW_AFTER_S;
  for (let i = 0; i < t.length; i++) {
    if (t[i] < wLo || t[i] > wHi) continue;
    for (let j = i + 1; j < t.length && t[j] - t[i] <= CRASH_MAX_S; j++) {
      const drop = s[i] - s[j] - (d[i] - d[j]);
      if (
        drop >= CRASH_DROP &&
        s[j] <= d[j] - CRASH_BELOW_DESIGN &&
        (s[j] <= CRASH_FRACTION * s[i] || s[j] <= CRASH_FLOOR)
      ) {
        if (!crash || drop > crash.magnitude) {
          crash = { kind: "crash", tStart: t[i], tEnd: t[j], magnitude: drop, fcSource };
        }
      }
    }
  }
  if (crash) events.push(crash);

  // Flick: rise after the crash minimum (or after the crack reference).
  const after = crash ? crash.tEnd : fcRef;
  let flick: RorEvent | null = null;
  for (let i = 0; i < t.length; i++) {
    if (t[i] < after) continue;
    for (let j = i + 1; j < t.length && t[j] - t[i] <= FLICK_MAX_S; j++) {
      const rise = s[j] - s[i] - (d[j] - d[i]);
      if (rise >= FLICK_RISE && (!flick || rise > flick.magnitude)) {
        flick = { kind: "flick", tStart: t[i], tEnd: t[j], magnitude: rise, fcSource };
      }
    }
  }
  if (flick) events.push(flick);
  return events;
}
