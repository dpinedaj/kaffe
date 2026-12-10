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
