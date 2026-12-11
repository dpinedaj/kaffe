import type { BrewMethodInfo, BrewStep } from "./brewCatalogue";
import { stepSeconds } from "./brewTimer";

/** Kaffe heuristic: 1 g of brewing water is taken as 1 ml, so g/s and ml/s are the same number. */
const STEP_ML_S = 0.5;

/** Families whose pours are a controlled stream; immersion, cold, pressure and cupping fills have no pace to coach. */
const RATE_FAMILIES: readonly BrewMethodInfo["family"][] = ["pour", "hybrid"];

export interface PourRate {
  /** Target pour speed in ml/s, rounded to 0.5. */
  mlPerS: number;
  /** Length of the pour window in seconds. */
  windowS: number;
}

/**
 * Target pour speed for a pour or bloom step: grams to pour divided by its pour window,
 * rounded to 0.5 ml/s (never below 0.5). Null where it does not apply (not a pour step,
 * no window, or an immersion / cold / pressure / cupping method).
 */
export function pourRate(step: BrewStep, family: BrewMethodInfo["family"]): PourRate | null {
  if (!RATE_FAMILIES.includes(family)) return null;
  if (step.kind !== "pour" && step.kind !== "bloom") return null;
  const start = stepSeconds(step.at);
  if (start == null || step.toG == null || step.pourEndS == null) return null;
  const grams = step.toG - (step.fromG ?? 0);
  const windowS = step.pourEndS - start;
  if (grams <= 0 || windowS <= 0) return null;
  const mlPerS = Math.max(STEP_ML_S, Math.round(grams / windowS / STEP_ML_S) * STEP_ML_S);
  return { mlPerS, windowS };
}

/** Format a rate for display: "5", "2.5". */
export function formatRate(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Kaffe heuristic: a pour is "slow" when the measured flow is under half the target rate. */
export const SLOW_POUR_RATIO = 0.5;
/** Seconds into a pour before the flow reading says anything (the stream starts from zero). */
export const SLOW_POUR_GRACE_S = 3;

/** True when the scale's flow is well under the step's target pour rate (ml/s, same number as g/s), after a short grace period. */
export function isSlowPour(flowGps: number, targetMlPerS: number, sincePourStartS: number): boolean {
  return targetMlPerS > 0 && sincePourStartS >= SLOW_POUR_GRACE_S && flowGps < targetMlPerS * SLOW_POUR_RATIO;
}
