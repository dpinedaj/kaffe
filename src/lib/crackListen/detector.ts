/**
 * First-crack listening: a pure, incremental detector over 50 ms audio frame features.
 * No DOM, no audio APIs: the browser adapter (audio.ts) produces frames, this decides.
 *
 * Every threshold below is a Kaffe heuristic (no published constants for phone-mic crack
 * detection); they are starting values meant to be tuned against real recordings.
 */

/** Version stamped on saved sessions so traces can be re-analysed after retuning. */
export const DETECTOR_VERSION = "1";

/** Frame period of the feature stream, seconds. Kaffe heuristic. */
export const FRAME_S = 0.05;
/** High-pass corner used when extracting features, Hz. Kaffe heuristic (crack energy sits in the upper audio band, away from fan and drum noise). */
export const HIGHPASS_HZ = 2500;
/** Rolling window for the noise baseline (median of high-passed RMS), seconds. Kaffe heuristic. */
export const BASELINE_S = 30;
/** Frames needed before a baseline is trusted (1 s). Kaffe heuristic. */
export const MIN_BASELINE_FRAMES = 20;
/**
 * A frame is a pop when its peak is at least this multiple of the baseline RMS. Kaffe heuristic, tuned on two
 * Nano 7 recordings: 6 missed one roast, 4 fired on fan noise, 5 alerted ~14 s before the FC press.
 */
export const POP_K = 5;
/** Minimum spacing between two pops, seconds. Kaffe heuristic. */
export const POP_GAP_S = 0.08;
/** Band rise: window for the mean RMS, seconds. Kaffe heuristic. */
export const RISE_WINDOW_S = 5;
/** Band rise: mean RMS above baseline by this many dB. Kaffe heuristic. */
export const RISE_DB = 3;
/** Band rise must hold this long before it counts, seconds. Kaffe heuristic. */
export const RISE_HOLD_S = 4;
/** Pops needed inside CLUSTER_S to alert. Kaffe heuristic. */
export const CLUSTER_N = 3;
/** Cluster window, seconds. Kaffe heuristic. */
export const CLUSTER_S = 10;
/** After a dismiss, no new alert for this long, seconds. Kaffe heuristic. */
export const REARM_S = 20;
/** Floor for the baseline so digital silence cannot make every frame a pop. Kaffe heuristic. */
export const BASELINE_FLOOR = 1e-5;

export interface Frame {
  /** Seconds since listening started. */
  t: number;
  /** High-passed RMS. */
  rms: number;
  /** High-passed absolute peak. */
  peak: number;
  /** Broadband RMS. */
  full: number;
}

export interface DetectorOptions {
  /** Seconds since listen start when alerts may begin; null = armed from the start. */
  armAt?: number | null;
  baselineS?: number;
  popK?: number;
  popGapS?: number;
  riseDb?: number;
  riseHoldS?: number;
  clusterN?: number;
  clusterS?: number;
  rearmS?: number;
}

export type DetectorEvent =
  | { type: "pop"; t: number }
  | { type: "alert"; t: number; pops: number; rise: boolean };

export interface DetectorState {
  t: number;
  /** Current noise baseline (median high-passed RMS), or null while warming up. */
  baseline: number | null;
  armed: boolean;
  armAt: number | null;
  riseActive: boolean;
  /** Pops inside the cluster window. */
  recentPops: number;
  /** An alert is open and waiting for dismiss(). */
  alerted: boolean;
  /** stop() was called: no more alerts this roast. */
  stopped: boolean;
}

export interface CrackDetector {
  push(frame: Frame): DetectorEvent[];
  state(): DetectorState;
  /** Close the open alert; no new alert for REARM_S. */
  dismiss(): void;
  setArmAt(armAt: number | null): void;
  /** First crack is marked: never alert again (cooling-fan noise must not fire). */
  stop(): void;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function createCrackDetector(opts: DetectorOptions = {}): CrackDetector {
  const baselineS = opts.baselineS ?? BASELINE_S;
  const popK = opts.popK ?? POP_K;
  const popGapS = opts.popGapS ?? POP_GAP_S;
  const riseDb = opts.riseDb ?? RISE_DB;
  const riseHoldS = opts.riseHoldS ?? RISE_HOLD_S;
  const clusterN = opts.clusterN ?? CLUSTER_N;
  const clusterS = opts.clusterS ?? CLUSTER_S;
  const rearmS = opts.rearmS ?? REARM_S;
  const riseRatio = 10 ** (riseDb / 20);

  let armAt: number | null = opts.armAt ?? null;
  /** Non-pop frames for the baseline median. */
  let base: { t: number; rms: number }[] = [];
  /** All frames in the rise window. */
  let win: { t: number; rms: number }[] = [];
  let pops: number[] = [];
  let lastPop = -Infinity;
  let riseSince: number | null = null;
  let riseActive = false;
  let alerted = false;
  let stopped = false;
  let rearmUntil = -Infinity;
  let t = 0;
  let baseline: number | null = null;

  return {
    push(f) {
      t = f.t;
      const events: DetectorEvent[] = [];
      const prior = baseline;

      const isPop = prior != null && f.peak >= popK * prior && f.t - lastPop >= popGapS;
      if (isPop) {
        lastPop = f.t;
        pops.push(f.t);
        events.push({ type: "pop", t: f.t });
      }
      pops = pops.filter((p) => p > f.t - clusterS);

      // Pops are excluded from the baseline so cracks do not raise their own threshold.
      if (!isPop && !(prior != null && f.peak >= popK * prior)) base.push({ t: f.t, rms: f.rms });
      while (base.length && base[0].t < f.t - baselineS) base.shift();
      baseline = base.length >= MIN_BASELINE_FRAMES ? Math.max(BASELINE_FLOOR, median(base.map((b) => b.rms))) : null;

      win.push({ t: f.t, rms: f.rms });
      while (win.length && win[0].t <= f.t - RISE_WINDOW_S) win.shift();
      const mean = win.reduce((a, b) => a + b.rms, 0) / win.length;
      if (baseline != null && mean >= baseline * riseRatio) {
        if (riseSince == null) riseSince = f.t;
        riseActive = f.t - riseSince >= riseHoldS;
      } else {
        riseSince = null;
        riseActive = false;
      }

      const armed = armAt == null || f.t >= armAt;
      // Only pops heard after arming count, so noise before the window cannot fire an alert the instant it opens.
      const live = armAt == null ? pops.length : pops.filter((p) => p >= armAt!).length;
      if (armed && !alerted && !stopped && f.t >= rearmUntil && live >= clusterN) {
        if (riseActive || live >= clusterN + 2) {
          alerted = true;
          events.push({ type: "alert", t: f.t, pops: live, rise: riseActive });
        }
      }
      return events;
    },
    state() {
      return {
        t,
        baseline,
        armed: armAt == null || t >= armAt,
        armAt,
        riseActive,
        recentPops: pops.length,
        alerted,
        stopped,
      };
    },
    dismiss() {
      alerted = false;
      rearmUntil = t + rearmS;
      pops = [];
    },
    setArmAt(next) {
      armAt = next;
    },
    stop() {
      stopped = true;
      alerted = false;
    },
  };
}

/** Second-order high-pass biquad (RBJ cookbook), in place over a copy. */
function highPass(samples: Float32Array, sampleRate: number, hz: number, q: number): Float32Array {
  const w0 = (2 * Math.PI * hz) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const b1 = -(1 + cos) / a0;
  const b2 = b0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float32Array(samples.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

/** Offline feature extraction: 2.5 kHz high-pass (Q 0.707) then 50 ms frames. For tests and tuning. */
export function featuresFromSamples(samples: Float32Array, sampleRate: number): Frame[] {
  const hp = highPass(samples, sampleRate, HIGHPASS_HZ, Math.SQRT1_2);
  const n = Math.round(sampleRate * FRAME_S);
  const frames: Frame[] = [];
  for (let start = 0; start + n <= samples.length; start += n) {
    let sumHp = 0, sumFull = 0, peak = 0;
    for (let i = start; i < start + n; i++) {
      sumHp += hp[i] * hp[i];
      sumFull += samples[i] * samples[i];
      const a = Math.abs(hp[i]);
      if (a > peak) peak = a;
    }
    frames.push({ t: (start + n) / sampleRate, rms: Math.sqrt(sumHp / n), peak, full: Math.sqrt(sumFull / n) });
  }
  return frames;
}
