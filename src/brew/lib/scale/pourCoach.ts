import type { BrewStep } from "../brewCatalogue";

export type PourStatus = "behind" | "on-track" | "ahead" | "done" | "over";
export type PourHint = "faster" | "slower" | "onTrack" | "stop" | "wait" | "over";

export interface PourInput {
  fromG: number;
  toG: number;
  /** Clock second the pour starts / should be finished by. */
  startS: number;
  pourEndS: number;
  elapsedS: number;
  /** Scale grams (tared at zero before the brew). */
  grams: number;
}

export interface PourCoach {
  expectedG: number;
  /** grams − expectedG (positive = ahead). */
  deltaG: number;
  status: PourStatus;
  hint: PourHint;
}

/** Tolerance around the expected line: max(8 g, 6% of this pour's amount). */
export function toleranceG(fromG: number, toG: number): number {
  return Math.max(8, 0.06 * Math.abs(toG - fromG));
}

export function expectedAt(fromG: number, toG: number, startS: number, pourEndS: number, elapsedS: number): number {
  const frac = Math.min(1, Math.max(0, (elapsedS - startS) / Math.max(1, pourEndS - startS)));
  return fromG + (toG - fromG) * frac;
}

export function pourCoach(i: PourInput): PourCoach {
  const expectedG = expectedAt(i.fromG, i.toG, i.startS, i.pourEndS, i.elapsedS);
  const deltaG = i.grams - expectedG;
  const tol = toleranceG(i.fromG, i.toG);
  // Reached the target of this pour: stop pouring (clearly past it: over).
  if (i.grams >= i.toG + tol) return { expectedG, deltaG, status: "over", hint: "over" };
  if (i.grams >= i.toG - 1) return { expectedG, deltaG, status: "done", hint: "stop" };
  if (deltaG < -tol) return { expectedG, deltaG, status: "behind", hint: "faster" };
  if (deltaG > tol) return { expectedG, deltaG, status: "ahead", hint: "slower" };
  return { expectedG, deltaG, status: "on-track", hint: "onTrack" };
}

/** First water: grams rose above `thresholdG` (after a tare) while the timer is still stopped. */
export const FIRST_POUR_G = 2;
/** A reading that falls from at least this much to ~0 is a tare (app button or the scale's own). */
export const TARE_FROM_G = 10;
/** A rise bigger than this in one reading is something being set down, not water being poured. */
export const MAX_POUR_STEP_G = 25;

export type AutoStartEvent = "arm" | "disarm" | "start" | null;
/**
 * "Start timer on first pour". Arms only after a tare (a fall from ≥ TARE_FROM_G to within ±1 g),
 * so opening the timer on an empty scale and then setting down the brewer does not start it.
 * Fires when grams rise past FIRST_POUR_G gradually; a sudden jump (brewer set down) disarms
 * until the next tare.
 */
export function autoStartStep(prevG: number | null, g: number, armed: boolean): AutoStartEvent {
  if (prevG != null && prevG >= TARE_FROM_G && Math.abs(g) <= 1) return "arm";
  if (!armed) return null;
  if (prevG != null && g - prevG > MAX_POUR_STEP_G) return "disarm";
  if (g > FIRST_POUR_G) return "start";
  return null;
}
export function detectFirstPour(grams: number, timerStopped: boolean, enabled: boolean, thresholdG = FIRST_POUR_G): boolean {
  return enabled && timerStopped && grams > thresholdG;
}

/** Exponential-free 1 s window average of flow samples. */
export function smoothFlow(samples: { at: number; gps: number }[], now: number, windowMs = 1000): number {
  const recent = samples.filter((s) => now - s.at <= windowMs);
  if (!recent.length) return 0;
  return recent.reduce((a, s) => a + s.gps, 0) / recent.length;
}

export type RetargetKind = "ok" | "overshoot" | "undershoot" | "last" | "beyondTotal";

export interface Retarget {
  kind: RetargetKind;
  /** Measured grams − the pour's target (positive = overshoot). */
  deltaG: number;
  /** Same tolerance as the pour coach: max(8 g, 6% of the pour). */
  toleranceG: number;
  /** Where the brew ends (the last pour's target), unchanged by a shift. */
  totalG: number;
  /** The steps with the remaining pours re-aimed; the same steps untouched unless a shift applies (overshoot / undershoot). */
  steps: BrewStep[];
}

const isPour = (s: BrewStep) => (s.kind === "pour" || s.kind === "bloom") && s.toG != null;

/**
 * The pour at `idx` ended with `grams` on the scale. When that misses the pour's target by more than the
 * coach tolerance (Kaffe heuristic: max(8 g, 6%)), suggest spreading the difference over the pours still to come
 * so the brew still ends at its total: the next pour starts from `grams`, the remaining amounts scale together.
 * A suggestion only: the caller decides whether to use `steps`. Past the total, or on the last pour, nothing can be re-aimed.
 */
export function retarget(steps: BrewStep[], idx: number, grams: number): Retarget {
  const cur = steps[idx];
  const pours = steps.map((s, i) => (isPour(s) ? i : -1)).filter((i) => i >= 0);
  const totalG = pours.length ? (steps[pours[pours.length - 1]].toG as number) : 0;
  if (!cur || !isPour(cur)) return { kind: "ok", deltaG: 0, toleranceG: 8, totalG, steps };
  const toG = cur.toG as number;
  const tol = toleranceG(cur.fromG ?? 0, toG);
  const deltaG = grams - toG;
  const base = { deltaG, toleranceG: tol, totalG, steps };
  const rest = pours.filter((i) => i > idx);
  if (!rest.length) return { ...base, kind: "last" };
  if (Math.abs(deltaG) <= tol) return { ...base, kind: "ok" };
  const left = totalG - grams;
  if (left <= 0) return { ...base, kind: "beyondTotal" };
  const planned = rest.reduce((a, i) => a + ((steps[i].toG as number) - (steps[i].fromG ?? 0)), 0);
  if (planned <= 0) return { ...base, kind: "ok" };
  const k = left / planned;
  const next = steps.slice();
  let from = grams;
  rest.forEach((i, n) => {
    const s = steps[i];
    const amount = (s.toG as number) - (s.fromG ?? 0);
    const to = n === rest.length - 1 ? totalG : Math.round(from + amount * k);
    next[i] = { ...s, fromG: from, toG: to };
    from = to;
  });
  return { ...base, kind: deltaG > 0 ? "overshoot" : "undershoot", steps: next };
}
