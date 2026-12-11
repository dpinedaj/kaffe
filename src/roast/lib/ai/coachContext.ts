import { ORIGINS, VARIETIES } from "../../../shared/lib/knowledge";
import type { GeneratedRoast, RoastIntent } from "../generate";
import type { RoastPlan } from "../crackListen/plan";
import { sampleAtTime } from "../curve";
import { BREW_IDS, DRINK_IDS, FLAVOR_IDS, PROCESS_IDS, STYLE_IDS } from "./overlayCoach";

/** Hard cap on the serialized context the AI panel sends from Studio and Live (characters of JSON). */
export const COACH_CONTEXT_MAX_CHARS = 6000;
/** Live keeps at most this many events (there are only four kinds, so this is a guard). */
export const LIVE_EVENTS_MAX = 8;

type Ctx = Record<string, unknown>;

/**
 * Keep a context under `maxChars` of JSON: drop the named keys in order until it fits, and as a last
 * resort keep only `page` with `truncated: true`. Never throws; the input is not mutated.
 */
export function capContext(ctx: Ctx, maxChars = COACH_CONTEXT_MAX_CHARS, dropOrder: string[] = ["allowed", "rules"]): Ctx {
  let out: Ctx = { ...ctx };
  for (const key of dropOrder) {
    if (JSON.stringify(out).length <= maxChars) return out;
    delete out[key];
  }
  if (JSON.stringify(out).length <= maxChars) return out;
  out = { page: ctx.page, truncated: true };
  return out;
}

const allowed = () => ({
  originIds: ORIGINS.map((o) => o.id),
  varietyIds: VARIETIES.map((v) => v.id),
  processes: PROCESS_IDS,
  brews: BREW_IDS,
  roastStyles: STYLE_IDS,
  drinkPlans: DRINK_IDS,
  flavorIds: FLAVOR_IDS,
});

const round = (n: number, d = 1) => Number(n.toFixed(d));

/** The Studio design in view: the intent (no manual anchor points) and the headline numbers of the generated roast. */
export function buildStudioContext(intent: RoastIntent, generated: GeneratedRoast): Ctx {
  const { manualAnchors: _anchors, ...rest } = intent;
  void _anchors;
  const ctx: Ctx = {
    page: "studio",
    intent: rest,
    result: {
      curveName: generated.curveName,
      dropLevel: Number(generated.profile.raw.recommended_level) || null,
      firstCrackTimeS: Math.round(generated.firstCrackTime),
      firstCrackTempC: round(generated.firstCrackTemp),
      totalTimeS: Math.round(generated.totalTime),
      dtr: round(generated.dtr, 3),
      dryS: Math.round(generated.dryTime),
      maillardS: Math.round(generated.mailTime),
      developmentS: Math.round(generated.devTime),
      densityClass: generated.densityClass,
      doseRatio: round(generated.doseRatio, 2),
      doseCapMet: generated.doseCapMet,
      devShortened: generated.devShortened,
    },
    allowed: allowed(),
  };
  return capContext(ctx);
}

export type LiveEventKind = "charge" | "dryEnd" | "firstCrack" | "roastEnd";

export interface LiveEvent {
  kind: LiveEventKind;
  /** Seconds on the roast clock (from Charge). */
  tS: number;
}

export interface LiveContextInput {
  profileName?: string | null;
  plan: RoastPlan | null;
  curve: { t: number; v: number }[];
  stage: string;
  /** Roast clock in seconds, or null before Charge. */
  elapsedS: number | null;
  events: LiveEvent[];
}

/**
 * The Live roast as the screen knows it. Live has no temperature probe, so BT and RoR are the planned
 * values from the profile at the current time (labelled as such), not measurements.
 */
export function buildLiveContext(input: LiveContextInput): Ctx {
  const { plan, curve, elapsedS } = input;
  let plannedBtC: number | null = null;
  let plannedRorCPerMin: number | null = null;
  if (elapsedS != null && curve.length > 1) {
    const bt = sampleAtTime(curve as never, elapsedS);
    const ahead = sampleAtTime(curve as never, elapsedS + 15);
    const behind = sampleAtTime(curve as never, Math.max(0, elapsedS - 15));
    if (bt != null) plannedBtC = round(bt);
    if (ahead != null && behind != null) plannedRorCPerMin = round(((ahead - behind) / 30) * 60);
  }
  const fc = input.events.find((e) => e.kind === "firstCrack");
  const events = input.events
    .slice(-LIVE_EVENTS_MAX)
    .map((e) => ({ kind: e.kind, tS: Math.round(e.tS) }));
  return capContext(
    {
      page: "live",
      profileName: input.profileName ? String(input.profileName).slice(0, 80) : null,
      stage: input.stage,
      elapsedS: elapsedS != null ? Math.round(elapsedS) : null,
      events,
      plan: plan
        ? {
            yellowS: plan.yellowS != null ? Math.round(plan.yellowS) : null,
            firstCrackS: plan.fcS != null ? Math.round(plan.fcS) : null,
            firstCrackTempC: plan.fcTemp != null ? round(plan.fcTemp) : null,
            endS: plan.endS != null ? Math.round(plan.endS) : null,
            targetDtr: plan.targetDtr != null ? round(plan.targetDtr, 3) : null,
          }
        : null,
      developmentS: fc && elapsedS != null ? Math.max(0, Math.round(elapsedS - fc.tS)) : null,
      plannedBtC,
      plannedRorCPerMin,
      probe: "none: BT and RoR above are the profile's plan, not measurements",
    },
    COACH_CONTEXT_MAX_CHARS,
    ["plan", "plannedRorCPerMin"],
  );
}
