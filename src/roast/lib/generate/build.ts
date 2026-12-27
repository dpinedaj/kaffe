import { expandCurve, levelToTemp, lightDoseRef, thermalDose, timeAtValue } from "../curve";
import { synthesizeRoast, type SynthResult } from "../rorSynth";
import { type CurveData, type Point } from "../../../shared/lib/kpro";
import { CHARGE_TEMP, DEV_ROR_FLOOR, DROP_TAIL_C, DROP_TAIL_S, DurationPlan, LIGHT_DOSE_CAP, MAIL_SLOPE_MAX, MIN_LIGHT_DEVELOPMENT_S, YELLOW_TEMP, clamp } from "./plan";

/** Yellow / FC / drop times and °C/min slopes read off the finished curve. */
export function measurePhases(poly: Point[], fcTemp: number, dropTemp: number): {
  dryTime: number;
  mailTime: number;
  devTime: number;
  drySlope: number;
  mailSlope: number;
  devSlope: number;
} {
  const t0 = poly[0]?.t ?? 7;
  const tYellow = timeAtValue(poly, YELLOW_TEMP) ?? t0 + 90;
  const tFc = timeAtValue(poly, fcTemp) ?? t0 + 300;
  const tEnd = timeAtValue(poly, dropTemp) ?? poly[poly.length - 1]?.t ?? tFc + 60;
  const dryTime = Math.max(1, tYellow - t0);
  const mailTime = Math.max(1, tFc - tYellow);
  const devTime = Math.max(1, tEnd - tFc);
  return {
    dryTime,
    mailTime,
    devTime,
    drySlope: Number(((YELLOW_TEMP - CHARGE_TEMP) / (dryTime / 60)).toFixed(1)),
    mailSlope: Number(((fcTemp - YELLOW_TEMP) / (mailTime / 60)).toFixed(1)),
    devSlope: Number((Math.max(0.5, dropTemp - fcTemp) / (devTime / 60)).toFixed(1)),
  };
}

export function applyTempMorph(points: Point[], fcTempDelta: number): Point[] {
  return points.map((p, i, arr) => ({
    t: p.t,
    v: p.v + (i === arr.length - 1 ? fcTempDelta * 0.4 : 0),
  }));
}

/**
 * Interior pins on a quadratic whose RoR falls from the phase start toward
 * `rorEnd` (°C/min). Endpoints stay exact; a single late “approach” pin is
 * not used — that made the 24→7 °C/min cliff on log0039.
 */
export function decliningRorPins(
  t0: number,
  v0: number,
  t1: number,
  v1: number,
  rorEnd: number,
  fractions: number[],
): Point[] {
  const spanS = t1 - t0;
  const dtMin = spanS / 60;
  if (spanS < 48 || dtMin <= 0 || v1 <= v0) return [];
  const avg = (v1 - v0) / dtMin;
  let r1 = clamp(rorEnd, 1.2, avg - 0.6);
  let r0 = 2 * avg - r1;
  if (r0 > 32) {
    r0 = 32;
    r1 = Math.max(1.2, 2 * avg - r0);
  }
  if (r0 < r1 + 1) return [];
  return fractions
    .filter((u) => u > 0.15 && u < 0.85)
    .map((u) => ({
      t: Number((t0 + spanS * u).toFixed(2)),
      v: Number((v0 + r0 * dtMin * u + 0.5 * (r1 - r0) * dtMin * u * u).toFixed(2)),
    }))
    .filter((p) => p.t >= t0 + 24 && p.t <= t1 - 24 && p.v > v0 + 1 && p.v < v1 - 0.8);
}

export interface RoastBuild {
  curve: CurveData;
  rorFc: number;
  rorDrop: number;
  pinError: number;
  feasible: boolean;
  /** The plan actually built (the dry phase may have been lengthened to keep the RoR smooth). */
  plan: DurationPlan;
}

/** Largest 2 s change of the central-difference RoR (°C/min) between 45 s and 2 s before the drop. */
function maxRorJump(poly: Point[], tDrop: number): number {
  let prev: number | null = null;
  let max = 0;
  let i = 0;
  const at = (t: number): number => {
    while (i > 0 && poly[i].t > t) i--;
    while (i + 1 < poly.length - 1 && poly[i + 1].t < t) i++;
    const a = poly[i];
    const b = poly[i + 1];
    return b.t > a.t ? a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v) : a.v;
  };
  for (let t = 45; t <= tDrop - 2; t += 2) {
    const r = ((at(t + 1) - at(t - 1)) / 2) * 60;
    if (prev != null) max = Math.max(max, Math.abs(r - prev));
    prev = r;
  }
  return max;
}

/** Studio-safe RoR smoothness: no 2 s RoR change above this (°C/min). */
const MAX_ROR_JUMP = 0.9;

/**
 * RoR-first synthesis (roast model v2): one smooth declining design RoR whose integral
 * hits yellow / first crack / drop at the plan times. Replaces the old piecewise time-warp
 * of the Nordic baseline (that made a 46 → 21 °C/min spike at the yellow join). A very fast
 * dehydration needs a peak the declining RoR cannot leave smoothly, so the dry phase (and the
 * phases after it) is lengthened in 6 % steps until the 2 s RoR change stays under ~1 °C/min.
 */
export function buildRoastCurve(startV: number, plan0: DurationPlan, fcTemp: number, dropTemp: number): RoastBuild {
  let plan = plan0;
  let build: SynthResult | null = null;
  for (let i = 0; i < 8; i++) {
    const tDrop = Math.max(plan.endS, plan.fcS + 10);
    build = synthesizeRoast({
      t0: plan.startS,
      v0: startV,
      tYellow: plan.dryS,
      tFc: plan.fcS,
      tDrop,
      yellowTemp: YELLOW_TEMP,
      fcTemp,
      dropTemp,
      tailS: DROP_TAIL_S,
      tailC: DROP_TAIL_C,
    });
    if (build.fallback || maxRorJump(expandCurve(build.curve), tDrop) <= MAX_ROR_JUMP) break;
    const d = 0.06 * (plan.dryS - plan.startS);
    plan = { ...plan, dryS: plan.dryS + d, fcS: plan.fcS + d, endS: plan.endS + d };
  }
  return { ...(build as SynthResult), plan };
}

/** Anchors of the synthesized curve (used where only anchors are compared, e.g. manual inference). */
export function fitAnchorsToPlan(anchors: Point[], plan: DurationPlan, fcTemp: number, dropTemp: number): Point[] {
  return buildRoastCurve(anchors[0]?.v ?? 48.8, plan, fcTemp, dropTemp).curve.anchors;
}

/** Maillard may be steepened by up to +50 % (steps of 12.5 %), inside the 7–MAIL_SLOPE_MAX °C/min clamp. */
const MAX_MAIL_BOOST = 0.5;
/** Last resort once development and drop are at their floors: keep steepening up to +100 % (still ≤ MAIL_SLOPE_MAX °C/min). */
const MAX_MAIL_BOOST_LAST = 1.0;
/** Fastest design RoR (°C/min) at first crack for a light plan that cannot decline cleanly. Kaffe heuristic (docs §4). */
export const LIGHT_CRACK_ROR_MAX = 16;
/** Smallest drop − crack gap (°C): 36 s of development at the 5 °C/min RoR floor needs 3 °C. */
export const MIN_DROP_GAP_C = 3;
/** Heavy flavors (body, deep sweet) at Light may sit above the 1.15× cap, up to this. */
export const LIGHT_HEAVY_DOSE_CAP = 1.25;

export interface LightCapState {
  boost: number;
  devScale: number;
  level: number;
}

export interface LightBuild {
  plan: DurationPlan;
  dropTemp: number;
  level: number;
  build: RoastBuild;
  poly: Point[];
  dose: number;
  state: LightCapState;
}

/**
 * Light dose cap. Passes, in order: (i) steepen Maillard (+12.5 % steps, up to +50 %, slope
 * clamp 7–MAIL_SLOPE_MAX), (ii) shorten development to its minimum, (iii) lower the drop one level step at a
 * time, never below first crack + 2.5 °C. Each pass rebuilds the curve (≤ 12 passes). A flavored
 * plan is built from the *flavor-free* state (`seed`) so flavor shifts stay relative to the
 * baseline: volatile goals come out shorter than none, heavy goals longer.
 */
export function buildLightCapped(
  startV: number,
  plan0: DurationPlan,
  fcTemp: number,
  roastLevels: number[],
  level0: number,
  opts: { seed?: LightCapState; capX?: number; lockLevel?: boolean; follow?: boolean } = {},
): LightBuild {
  const ref = lightDoseRef();
  const capX = opts.capX ?? LIGHT_DOSE_CAP;
  const dev0 = plan0.endS - plan0.fcS;
  const shape = (st: LightCapState, dropTemp: number): DurationPlan => {
    const slope = clamp(plan0.mailSlope * (1 + st.boost), 7, MAIL_SLOPE_MAX);
    const k = Math.max(1, slope / plan0.mailSlope);
    const fcS = Math.max(plan0.dryS + (plan0.fcS - plan0.dryS) / k, plan0.dryS + ((fcTemp - YELLOW_TEMP) / MAIL_SLOPE_MAX) * 60);
    const dev = Math.max(Math.min(dev0, MIN_LIGHT_DEVELOPMENT_S), dev0 * st.devScale);
    return {
      ...plan0,
      fcS,
      endS: fcS + dev,
      mailSlope: Number(slope.toFixed(1)),
      dtr: dev / (fcS + dev),
      devSlope: Number((((dropTemp - fcTemp) / dev) * 60).toFixed(1)),
    };
  };
  // The passes below revisit the same state, and each build solves the whole curve.
  const built = new Map<string, LightBuild>();
  const make = (st: LightCapState): LightBuild => {
    const key = `${st.boost}|${st.devScale}|${st.level}`;
    const hit = built.get(key) ?? solve(st);
    built.set(key, hit);
    return hit;
  };
  const solve = (st: LightCapState): LightBuild => {
    const dropTemp = levelToTemp(roastLevels, st.level) ?? 210;
    let p = shape(st, dropTemp);
    let build = buildRoastCurve(startV, p, fcTemp, dropTemp);
    // Only shorten development while its RoR is under the floor: max(5, min(0.55 · RoR_FC, 10)).
    p = build.plan;
    const dev = p.endS - p.fcS;
    const avg = ((dropTemp - fcTemp) / dev) * 60;
    const need = Math.max(DEV_ROR_FLOOR, Math.min(0.55 * build.rorFc, 10));
    if (avg < need - 0.05) {
      const dev2 = Math.max(MIN_LIGHT_DEVELOPMENT_S, ((dropTemp - fcTemp) / need) * 60);
      p = { ...p, endS: p.fcS + dev2, dtr: dev2 / (p.fcS + dev2) };
      build = buildRoastCurve(startV, p, fcTemp, dropTemp);
      p = build.plan;
    }
    const poly = expandCurve(build.curve);
    const tDrop = timeAtValue(poly, dropTemp) ?? p.endS;
    return { plan: p, dropTemp, level: st.level, build, poly, dose: thermalDose(poly, tDrop), state: st };
  };
  let st: LightCapState = opts.seed ? { ...opts.seed } : { boost: 0, devScale: 1, level: level0 };
  // Never below first crack + 2.5 °C, whatever the seed says.
  while (!opts.lockLevel && (levelToTemp(roastLevels, st.level) ?? 210) < fcTemp + MIN_DROP_GAP_C && st.level < roastLevels.length - 1) {
    st.level = Math.round((st.level + 0.1) * 10) / 10;
  }
  let cur = make(st);
  for (let pass = 1; pass <= 18 && ((!opts.follow && cur.dose > capX * ref) || !cur.build.feasible); pass++) {
    const overCap = !opts.follow && cur.dose > capX * ref;
    if (st.boost < MAX_MAIL_BOOST && plan0.mailSlope * (1 + st.boost) < MAIL_SLOPE_MAX) {
      st = { ...st, boost: Math.min(MAX_MAIL_BOOST, st.boost + 0.125) };
    } else if (!overCap) {
      break;
    } else if (st.devScale > MIN_LIGHT_DEVELOPMENT_S / Math.max(dev0, 1) + 1e-6 && dev0 > MIN_LIGHT_DEVELOPMENT_S) {
      // Shorten only as far as the cap needs, and only while the RoR can still decline into the drop.
      // Jumping to the minimum left low-density lots 12 °C to climb in 36 s (RoR rising after crack).
      let lo = MIN_LIGHT_DEVELOPMENT_S / dev0;
      let hi = st.devScale;
      for (let i = 0; i < 5; i++) {
        const mid = 0.5 * (lo + hi);
        const trial = make({ ...st, devScale: mid });
        if (!trial.build.feasible || trial.dose <= capX * ref) lo = mid;
        else hi = mid;
      }
      const under = make({ ...st, devScale: lo });
      st = { ...st, devScale: under.build.feasible && under.dose <= capX * ref ? lo : hi };
      cur = make(st);
      break;
    } else {
      const nextLvl = Math.round((st.level - 0.1) * 10) / 10;
      const nextDrop = levelToTemp(roastLevels, nextLvl) ?? 0;
      if (opts.lockLevel || nextLvl <= 0 || nextDrop < fcTemp + MIN_DROP_GAP_C) {
        if (st.boost < MAX_MAIL_BOOST_LAST && plan0.mailSlope * (1 + st.boost) < MAIL_SLOPE_MAX) st = { ...st, boost: Math.min(MAX_MAIL_BOOST_LAST, st.boost + 0.125) };
        else break;
      } else st = { ...st, level: nextLvl };
    }
    cur = make(st);
  }
  if (opts.follow && cur.dose > capX * ref && plan0.mailSlope * (1 + st.boost) < MAIL_SLOPE_MAX) {
    // Flavored plan above its (heavy-goal) cap: the smallest extra steepening that reaches it, found
    // continuously so the result stays monotone in the flavor weight.
    let lo = st.boost;
    let hi = MAX_MAIL_BOOST_LAST;
    let best = cur;
    for (let i = 0; i < 7; i++) {
      const mid = 0.5 * (lo + hi);
      const trial = make({ ...st, boost: mid });
      if (trial.dose > capX * ref) lo = mid;
      else {
        hi = mid;
        best = trial;
      }
    }
    if (best.dose <= capX * ref) cur = best;
  }
  // Never hand out a curve that cannot decline and is still climbing hard at crack: give development
  // the time it needs, even above the dose cap (reported by doseCapMet).
  for (let i = 0; i < 20 && !cur.build.feasible && cur.build.rorFc > LIGHT_CRACK_ROR_MAX; i++) {
    cur = make({ ...cur.state, devScale: cur.state.devScale * 1.04 });
  }
  return cur;
}
