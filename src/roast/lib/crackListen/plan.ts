import { expandCurve, timeAtValue } from "../curve";
import type { KproProfile } from "../../../shared/lib/kpro";
import { designEndTime } from "../overlay";

/** Yellow (end of drying) temperature, degrees C. Matches the roast model's drying definition. */
export const YELLOW_TEMP_C = 150;
/** Listening starts this long before expected first crack, seconds. Kaffe heuristic. */
export const ARM_LEAD_S = 90;

/** The designed roast timeline for a profile, in seconds from charge. */
export interface RoastPlan {
  yellowS: number | null;
  fcS: number | null;
  fcTemp: number | null;
  endS: number | null;
  /** Target development time ratio, (end - fc) / end. */
  targetDtr: number | null;
}

export function planFromProfile(profile: KproProfile): RoastPlan {
  const poly = expandCurve(profile.roast);
  const fcTemp = parseFloat(profile.raw.expect_fc ?? "");
  const fcOk = Number.isFinite(fcTemp) && fcTemp > 0;
  const fcS = fcOk ? timeAtValue(poly, fcTemp) : null;
  const endS = designEndTime(profile, Number(profile.raw.recommended_level));
  const yellowS = timeAtValue(poly, YELLOW_TEMP_C);
  const targetDtr = fcS != null && endS != null && endS > fcS ? (endS - fcS) / endS : null;
  return { yellowS, fcS, fcTemp: fcOk ? fcTemp : null, endS, targetDtr };
}

/** Seconds since listen start when alerts may begin, or null = armed from the start. */
/** Without a plan, arm this long after Charge. Earliest Nano 7 crack seen in 48 logs was ~250 s. Kaffe heuristic. */
export const NO_PLAN_ARM_S = 180;
/** Without a Charge tap, arm this long after Start (preheat comes first). Kaffe heuristic. */
export const NO_CHARGE_ARM_S = 240;

/**
 * When the crack alert may fire, in seconds since listening started. Never null: arming from the start
 * would turn preheat, charge and handling noise into false alerts.
 */
export function armAtFor(chargeOffsetS: number | null, expectedFcS: number | null): number {
  if (chargeOffsetS == null) return NO_CHARGE_ARM_S;
  if (expectedFcS == null) return chargeOffsetS + NO_PLAN_ARM_S;
  return Math.max(chargeOffsetS, chargeOffsetS + expectedFcS - ARM_LEAD_S);
}

/** Live development numbers after a first-crack mark (all in roast seconds). */
export function developmentNow(nowS: number, fcMarkS: number, targetDtr: number | null) {
  const devS = Math.max(0, nowS - fcMarkS);
  return {
    devS,
    dtr: nowS > 0 ? devS / nowS : 0,
    endS: targetDtr != null && targetDtr < 1 ? fcMarkS / (1 - targetDtr) : null,
  };
}

/**
 * Warn when the planned end leaves less development than this (s). Kaffe heuristic: log0046 ended 43 s
 * after crack (14 %) against 78 to 98 s (about 20 %) in the logs that tasted as designed.
 */
export const MIN_DEVELOPMENT_S = 60;

/**
 * Seconds of development the plan leaves, if below MIN_DEVELOPMENT_S, else null. Before a first-crack
 * mark it uses the planned crack; after a mark it uses the real mark against the planned end.
 */
export function shortDevelopmentS(plan: RoastPlan, fcMarkS: number | null): number | null {
  const fc = fcMarkS ?? plan.fcS;
  if (fc == null || plan.endS == null) return null;
  const dev = plan.endS - fc;
  return dev < MIN_DEVELOPMENT_S ? Math.max(0, dev) : null;
}
