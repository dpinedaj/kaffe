import { expandCurve, valueAtTime } from "../curve";
import { parseKlog, type RoastLog } from "../klog";
import { DEVIATION_BAND, DEVIATION_SUMMARY_START } from "../overlay";
import { ROR_SMOOTH_WINDOW_S } from "../rorEvents";
import type { KproProfile, Point } from "../../../shared/lib/kpro";
import type { LiveSample } from "../../roasters/types";

/**
 * Deterministic live roast monitor (no LLM, no network). Consumes LiveSample events and computes a
 * smoothed RoR, deviation from the design curve, drift alerts and a first-crack time prediction.
 * Every constant below is a Kaffe heuristic (no published values); see docs/ROAST-MODEL.md.
 */

/** Trailing least-squares window for the RoR estimate (s). Same width as the Overlay's 15 s smoothing, but trailing (a live view cannot see the future). */
export const MONITOR_ROR_WINDOW_S = ROR_SMOOTH_WINDOW_S;
/** Minimum samples in the window before an RoR is reported. */
export const MONITOR_ROR_MIN_SAMPLES = 5;
/** Deviation band (°C): the Overlay's ±3 °C. */
export const MONITOR_BAND = DEVIATION_BAND;
/** Ignore deviation before this roast time (s): the charge transient. Same as the Overlay summary. */
export const MONITOR_DEVIATION_START_S = DEVIATION_SUMMARY_START;
/** Drift alert needs |deviation| at or beyond the band for this long (s), so a one-sample blip is ignored. */
export const MONITOR_ALERT_HOLD_S = 10;
/** Hysteresis: an alert clears (and may re-fire) only after |deviation| falls this far inside the band (°C). */
export const MONITOR_CLEAR_MARGIN = 1;
/** First-crack prediction needs at least this RoR (°C/min) and this roast time (s). */
export const MONITOR_FC_MIN_ROR = 1;
export const MONITOR_FC_MIN_T = 60;

export type DeviationState = "ok" | "above" | "below";

export type MonitorEvent =
  | { type: "deviation"; t: number; dir: "above" | "below"; deviation: number }
  | { type: "deviation-clear"; t: number; deviation: number }
  | { type: "fc-temp-reached"; t: number; temp: number };

export interface FcPrediction {
  /** Predicted roast time of first crack (s). */
  atS: number;
  /** Seconds from now. */
  remainingS: number;
  /** Temperature the prediction aims at (the profile's expect_fc). */
  targetTemp: number;
}

export interface MonitorSnapshot {
  t: number;
  meanTemp: number | null;
  /** Smoothed RoR, °C/min; null until the window has enough samples. */
  ror: number | null;
  profileTemp: number | null;
  /** meanTemp - profileTemp. */
  deviation: number | null;
  state: DeviationState;
  fcPrediction: FcPrediction | null;
}

export interface MonitorMarks {
  cc: number | null;
  fc: number | null;
  end: number | null;
}

export interface LiveMonitor {
  push(sample: LiveSample): MonitorEvent[];
  snapshot(): MonitorSnapshot;
  markCc(t: number): void;
  markFc(t: number): void;
  end(t: number): void;
  marks(): MonitorMarks;
  alerts(): MonitorEvent[];
  samples(): LiveSample[];
  /** The session as klog text (same layout Kaffelogic writes; parse it with parseKlog). */
  toKlogText(roastDate?: Date): string;
  toLog(fileName?: string, roastDate?: Date): RoastLog;
}

/** Least-squares slope (°C per minute) over a trailing window; null if too sparse. */
export function trailingRor(ts: number[], vs: number[], windowS = MONITOR_ROR_WINDOW_S): number | null {
  const n = ts.length;
  if (n === 0) return null;
  const tNow = ts[n - 1];
  let lo = n - 1;
  while (lo > 0 && ts[lo - 1] >= tNow - windowS) lo--;
  const m = n - lo;
  if (m < MONITOR_ROR_MIN_SAMPLES || tNow - ts[lo] < windowS / 2) return null;
  let st = 0;
  let sv = 0;
  for (let i = lo; i < n; i++) {
    st += ts[i];
    sv += vs[i];
  }
  const mt = st / m;
  const mv = sv / m;
  let num = 0;
  let den = 0;
  for (let i = lo; i < n; i++) {
    num += (ts[i] - mt) * (vs[i] - mv);
    den += (ts[i] - mt) ** 2;
  }
  return den > 0 ? (num / den) * 60 : null;
}

function firstTimeAt(poly: Point[], value: number): number | null {
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    if (a.v < value && b.v >= value) return b.v === a.v ? a.t : a.t + ((value - a.v) / (b.v - a.v)) * (b.t - a.t);
  }
  return null;
}

export function createLiveMonitor(
  profile: KproProfile | null,
  opts: { band?: number; holdS?: number; clearMargin?: number } = {},
): LiveMonitor {
  const band = opts.band ?? MONITOR_BAND;
  const holdS = opts.holdS ?? MONITOR_ALERT_HOLD_S;
  const clearMargin = opts.clearMargin ?? MONITOR_CLEAR_MARGIN;

  const poly: Point[] = profile ? expandCurve(profile.roast) : [];
  const fcTempRaw = parseFloat(profile?.raw.expect_fc ?? "");
  const fcTemp = Number.isFinite(fcTempRaw) && fcTempRaw > 0 ? fcTempRaw : null;
  const fcDesignS = fcTemp != null ? firstTimeAt(poly, fcTemp) : null;
  const designRorAtFc =
    fcDesignS != null
      ? ((valueAtTime(poly, fcDesignS + 5) ?? NaN) - (valueAtTime(poly, Math.max(0, fcDesignS - 5)) ?? NaN)) * 6
      : NaN;

  const ts: number[] = [];
  const temps: number[] = [];
  const samples: LiveSample[] = [];
  const rors: (number | null)[] = [];
  const alerts: MonitorEvent[] = [];
  const marks: MonitorMarks = { cc: null, fc: null, end: null };
  let state: DeviationState = "ok";
  let outSince: number | null = null;
  let outDir: "above" | "below" | null = null;
  let fcReachedFired = false;
  let last: MonitorSnapshot = {
    t: 0,
    meanTemp: null,
    ror: null,
    profileTemp: null,
    deviation: null,
    state: "ok",
    fcPrediction: null,
  };

  const profileAt = (s: LiveSample): number | null => (s.profileTemp != null ? s.profileTemp : valueAtTime(poly, s.t));

  function predict(t: number, temp: number, ror: number | null): FcPrediction | null {
    if (fcTemp == null || marks.fc != null || ror == null || t < MONITOR_FC_MIN_T || temp >= fcTemp) return null;
    // Heuristic: RoR falls toward crack, so aim with the mean of the current RoR and the design RoR at crack.
    const eff = Number.isFinite(designRorAtFc) ? (ror + Math.max(designRorAtFc, 0)) / 2 : ror;
    if (eff < MONITOR_FC_MIN_ROR) return null;
    const remainingS = ((fcTemp - temp) / eff) * 60;
    return { atS: t + remainingS, remainingS, targetTemp: fcTemp };
  }

  function push(s: LiveSample): MonitorEvent[] {
    const out: MonitorEvent[] = [];
    if (s.meanTemp == null || !Number.isFinite(s.meanTemp) || (ts.length && s.t <= ts[ts.length - 1])) return out;
    ts.push(s.t);
    temps.push(s.meanTemp);
    samples.push(s);
    const ror = trailingRor(ts, temps);
    rors.push(ror);
    const pt = profileAt(s);
    const dev = pt != null ? s.meanTemp - pt : null;

    if (dev != null && s.t >= MONITOR_DEVIATION_START_S) {
      const dir = dev >= band ? "above" : dev <= -band ? "below" : null;
      if (state === "ok") {
        if (dir) {
          if (outDir !== dir) {
            outDir = dir;
            outSince = s.t;
          }
          if (outSince != null && s.t - outSince >= holdS) {
            state = dir;
            const ev: MonitorEvent = { type: "deviation", t: s.t, dir, deviation: dev };
            alerts.push(ev);
            out.push(ev);
          }
        } else {
          outDir = null;
          outSince = null;
        }
      } else if (Math.abs(dev) <= band - clearMargin) {
        state = "ok";
        outDir = null;
        outSince = null;
        const ev: MonitorEvent = { type: "deviation-clear", t: s.t, deviation: dev };
        alerts.push(ev);
        out.push(ev);
      }
    }
    if (fcTemp != null && !fcReachedFired && s.meanTemp >= fcTemp) {
      fcReachedFired = true;
      out.push({ type: "fc-temp-reached", t: s.t, temp: s.meanTemp });
    }
    last = {
      t: s.t,
      meanTemp: s.meanTemp,
      ror,
      profileTemp: pt,
      deviation: dev,
      state,
      fcPrediction: predict(s.t, s.meanTemp, ror),
    };
    return out;
  }

  function toKlogText(roastDate = new Date()): string {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(profile?.raw ?? {})) lines.push(`${k}:${v}`);
    lines.push(`roast_date:${roastDate.toISOString()}`);
    lines.push("source:kaffe-live-monitor");
    const end = marks.end ?? (ts.length ? ts[ts.length - 1] : 0);
    if (marks.cc != null) lines.push(`!colour_change:${marks.cc}`);
    if (marks.fc != null) lines.push(`!first_crack:${marks.fc}`);
    lines.push(`!roast_end:${end}`);
    lines.push("!roast_end_reason:0");
    if (marks.fc != null && end > 0) lines.push(`!development_percent:${Math.round(((end - marks.fc) / end) * 100)}`);
    lines.push("offsets");
    lines.push(
      "time\t#spot_temp\t#=temp\t=mean_temp\t=profile\tprofile_ROR\t=actual_ROR\t#=desired_ROR\tpower_kW\t#volts-9\t#Kp\t#Ki\t#Kd\t#^actual_fan_RPM",
    );
    const r2 = (n: number) => Math.round(n * 100) / 100;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const m = s.meanTemp as number;
      const pt = profileAt(s) ?? m;
      const designRor = poly.length
        ? ((valueAtTime(poly, s.t + 5) ?? pt) - (valueAtTime(poly, Math.max(0, s.t - 5)) ?? pt)) * 6
        : 0;
      lines.push(
        [s.t, m, m, m, pt, designRor, s.ror ?? rors[i] ?? 0, designRor, s.powerKW ?? 0, 0, 0, 0, 0, s.fanRPM ?? 0]
          .map(r2)
          .join("\t"),
      );
    }
    return lines.join("\n") + "\n";
  }

  return {
    push,
    snapshot: () => last,
    markCc: (t) => void (marks.cc = t),
    markFc: (t) => void (marks.fc = t),
    end: (t) => void (marks.end = t),
    marks: () => ({ ...marks }),
    alerts: () => [...alerts],
    samples: () => [...samples],
    toKlogText,
    toLog: (fileName = "kaffe-live.klog", roastDate) => parseKlog(toKlogText(roastDate), fileName),
  };
}
