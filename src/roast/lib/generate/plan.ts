import { levelToTemp } from "../curve";
import { type RoastStyleId, type VarietyInfo } from "../../../shared/lib/knowledge";
import { type Point } from "../../../shared/lib/kpro";
import { isRtd, type RoastIntent } from "../../../shared/lib/roastIntent";
import { Adjustment, RoastFamily } from "./types";
import { HEAVY_FLAVORS, REFERENCE_DENSITY_GL, REFERENCE_MOISTURE, VOLATILE_FLAVORS, flavorMass } from "./adjust";

/** `endTemp` is drop °C (recommended level), not the last Bézier handle past drop. */
export function inferStyleFromCurve(dtr: number, endTemp: number, devS?: number): RoastStyleId {
  // Medium may realise a DTR under 18.5 % where the dev RoR floor binds (KAF-17) but keeps its
  // style minimum development, while a light plan near the medium drop develops far less.
  const longDev = devS != null && devS >= MIN_DEV_MEDIUM_S - 0.5;
  if (endTemp < 211.4 || (dtr < 0.185 && endTemp < 213 && !longDev)) return "light";
  if (endTemp > 213.8 || dtr > 0.232) return "dark";
  return "medium";
}

/**
 * Pace families from official / community KL evidence:
 * - Nordic Light: ~5:20–6:30, DTR ~20% (community fast filter)
 * - Classic / Ninja / Firestarter: ~9:00–9:35, FC ~7:40, DTR ~20% at L3
 * - Slow dark/espresso: ~10–12 min (Nano 7 typical ~10 min at 120 g)
 */
export const FAMILY_TOTAL_S: Record<RoastFamily, number> = {
  nordic: 400,
  classic: 540,
  slow: 660,
};

export const FAMILY_DTR: Record<RoastFamily, number> = {
  nordic: 0.2,
  classic: 0.21,
  slow: 0.23,
};

export interface DurationPlan {
  family: RoastFamily;
  startS: number;
  dryS: number;
  fcS: number;
  endS: number;
  dtr: number;
  fcTemp: number;
  /** Dehydration slope, °C/min from ~50°C to yellow (~150°C). */
  drySlope: number;
  /** Maillard slope, °C/min from yellow to first crack. */
  mailSlope: number;
  /** Development slope, °C/min from first crack to drop. */
  devSlope: number;
}

export function pickRoastFamilyFromTotal(endS: number): RoastFamily {
  if (endS < 465) return "nordic";
  if (endS < 600) return "classic";
  return "slow";
}

export const CHARGE_TEMP = 50;
/**
 * Shortest development Kaffe will design. Official Nordic Light cores run about a
 * minute; Alstrup et al. (2020) tested 90 s as their shortest arm on a drum, so below
 * ~60 s the curve is extrapolating past any published cup data.
 */
export const MIN_DEVELOPMENT_S = 60;
/**
 * Light roasts are designed by development RoR, not DTR: a light drop sits only a few °C
 * above crack, so a DTR floor would stall the RoR at 2–3 °C/min (baked development).
 * Floor: average development RoR ≥ max(5, 0.55 · RoR at crack) °C/min, min 30 s.
 * Medium and dark use the same floor as a ceiling on the DTR stretch (docs §4): DTR sets
 * development only while the RoR stays above it.
 */
export const MIN_LIGHT_DEVELOPMENT_S = 36;
export const DEV_ROR_FLOOR = 5;
/**
 * Per-style minimum development for medium and dark (Kaffe heuristic, docs §4): a "dark" plan with
 * the 60 s absolute minimum is not dark. If the drop sits too near crack to hold both this and the
 * RoR floor, the drop is raised, not development cut.
 */
export const MIN_DEV_MEDIUM_S = 75;
export const MIN_DEV_DARK_S = 90;
/** Kaffelogic levels run 0.1–5.9; the medium raise stops at the medium/dark classifier edge. */
export const MAX_AUTO_LEVEL = 5.9;
export const MEDIUM_DROP_CAP_C = 213.8;
export function minDevForStyle(style: RoastStyleId): number {
  return style === "dark" ? MIN_DEV_DARK_S : style === "medium" ? MIN_DEV_MEDIUM_S : MIN_DEVELOPMENT_S;
}
/** Light dose cap: Kaffe heuristic (docs §4). */
export const LIGHT_DOSE_CAP = 1.15;
export const YELLOW_TEMP = 150;
/** Official Nordic last minute is ~1 °C/min. Cooling is klog roast_end, not this tail. */
export const DROP_TAIL_S = 60;
export const DROP_TAIL_C = 2;
/** Hernández / Schwartzberg-style reference: mid-altitude washed Arabica, Nano 7 fluid bed. */
const ROR_DRY_REF = 40;
/** Average 50→150 °C slope the Nano can sustain; the Nordic baseline averages ~46 and peaks near 59 °C/min (previous clamp 85). Above this the declining design RoR needs an unrealistic peak. Kaffe heuristic. */
const DRY_SLOPE_MAX = 60;
const DRY_OVER_MAIL_C = 26;
const ROR_MAIL_REF = 12;
/**
 * Upper bound (°C/min) of the designed Maillard slope. Kaffe heuristic from Nano 7 log tracking
 * (120 g): average lag in the 150 °C to first-crack window stays within about 3 °C up to ~16-20 °C/min;
 * at 26.5 °C/min the heater saturates (~90 % power), lag reaches 4-7 °C and the PID surges before crack.
 */
export const MAIL_SLOPE_MAX = 20;
const ROR_DEV_REF = 7;
const FC_TEMP_REF = 203.5;
/** Probe gap so a *guessed* crack still leaves a development band (docs §3). Measured crack is lot knowledge and may sit closer. */
export const FC_BELOW_DROP_C = 4;
export const MEASURED_FC_BELOW_DROP_C = 0.8;

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function estimateFirstCrackTemp(_intent: RoastIntent, adj: Adjustment, densityGL: number): number {
  const rho = clamp(densityGL, 560, 800);
  return clamp(
    FC_TEMP_REF +
      (3.8 * (rho - REFERENCE_DENSITY_GL)) / 80 +
      adj.fcTemp,
    196,
    212,
  );
}

export function clampFirstCrackTemp(
  fc: number,
  dropTemp: number,
  kind: "estimate" | "measured" = "estimate",
): number {
  const gap = kind === "measured" ? MEASURED_FC_BELOW_DROP_C : FC_BELOW_DROP_C;
  const hi = Math.min(222, dropTemp - gap);
  return clamp(fc, 185, Math.max(185, hi));
}

/** Roast style → drop on the Nordic table. First-crack °C does not move the colour stop. */
export function resolveDropLevel(
  roastLevels: number[],
  styleLevel: number,
): { level: number; dropTemp: number } {
  return { level: styleLevel, dropTemp: levelToTemp(roastLevels, styleLevel) ?? 212 };
}

/**
 * Floor the RoR-error controller may ask for while catching the profile.
 * Kaffelogic Studio flags the Nordic baseline −0.7 when the curve itself
 * never goes below ~0.8 °C/min: that slack lets tracking look like a crash.
 * Studio recommends design min RoR − 1 (e.g. −0.1 for a curve whose RoR
 * never drops below 0.9 °C/min), so write that, clamped to [−1, −0.1].
 * Measured from charge + 20 s through drop (charge skipped).
 */
export function minDesiredRor(ror: Point[], tStart: number, tEnd: number): number {
  let min = Infinity;
  for (const p of ror) {
    if (p.t < tStart || p.t > tEnd) continue;
    if (p.v < min) min = p.v;
  }
  if (!Number.isFinite(min)) min = 4;
  return clamp(Math.round((min - 1) * 10) / 10, -1, -0.1);
}

/**
 * Phase times from roast kinetics, not from a single family bucket.
 *
 * Dehydration (Schwartzberg 2002; Hernández et al. 2007): moisture loss is Arrhenius
 * diffusion ~ X²/d²·exp(−E/RT). We don't integrate the ODE; we keep the same
 * dependencies as a drying slope: wetter and denser seed slow the 50→150°C rise.
 * Steeper dry slope preserves acidity and aroma; shallower builds body
 * (Royal Coffee water-activity / Maillard cupping).
 *
 * Maillard (van Boekel 2006; Royal Coffee aW): faster through 150°C→FC → brighter
 * acidity and thinner body; slower → viscosity and caramel.
 *
 * First crack: typically 196–205°C internal, 203–210°C on a naked KL probe.
 * Denser seed cracks hotter/later (stronger cell wall, more energy). Moisture
 * mainly delays the *time* to crack via evaporative cooling, not the crack temp.
 *
 * Development time at constant colour is a real sensory lever (Münchow et al.
 * 2020; Alstrup et al. 2020). Rao’s 20–25% DTR is craft for drums at
 * typical load; high energy-to-batch (sample / fluid-bed Nano) can sit nearer
 * 15%. Hilder: default KL ~20% at light levels. Formula below is that Nano
 * band, not a claim that 20–25% is a law.
 */
export function durationPlan(
  intent: RoastIntent,
  variety: VarietyInfo,
  adj: Adjustment,
  densityGL: number,
  dropTemp: number,
  /** Medium/dark flavored plan: the flavor-free development (s) and the flavor shift on it (docs §8). */
  devRef?: { devS: number; flavorDevS: number },
): DurationPlan {
  const volatile = flavorMass(intent, VOLATILE_FLAVORS) + (variety.flavorLean.some((id) => VOLATILE_FLAVORS.includes(id)) ? 0.3 : 0);
  const heavy =
    flavorMass(intent, HEAVY_FLAVORS) +
    (variety.flavorLean.includes("body") || variety.flavorLean.includes("deepSweet")
      ? 0.3
      : 0);
  const moisture = intent.moisture != null && Number.isFinite(intent.moisture) ? clamp(intent.moisture, 6, 16) : REFERENCE_MOISTURE;
  const rho = clamp(densityGL, 560, 800);
  const sizeK = variety.beanSize === "large" ? 0.82 : variety.beanSize === "small" ? 1.08 : 1;
  let processK = 1;
  if (intent.process === "washed") processK = 1.04;
  if (intent.process === "natural") processK = 0.94;
  if (intent.process === "honey") processK = 0.92;
  if (intent.process === "anaerobic") processK = 0.9;
  const beanK = (REFERENCE_DENSITY_GL / rho) ** 0.5 * (REFERENCE_MOISTURE / moisture) ** 0.45 * sizeK * processK;

  const kDry =
    1 +
    0.18 * volatile -
    0.16 * heavy +
    (intent.roastStyle === "light" ? 0.12 : 0) +
    (intent.roastStyle === "dark" ? -0.1 : 0) +
    (intent.brew === "filter" ? 0.05 : 0) +
    (intent.brew === "espresso" ? -0.08 : 0) +
    (isRtd(intent) ? (intent.altitudeM >= 1500 ? 0.08 : 0.03) : 0);
  const kMail =
    1 +
    0.2 * volatile -
    0.22 * heavy +
    (intent.roastStyle === "light" ? 0.18 : 0) +
    (intent.roastStyle === "dark" ? -0.12 : 0) +
    (intent.process === "honey" ? -0.08 : 0) +
    (isRtd(intent) ? 0.12 : 0);
  const kDev =
    1 +
    0.15 * volatile -
    0.2 * heavy +
    (intent.roastStyle === "light" ? 0.12 : 0) +
    (intent.roastStyle === "dark" ? -0.15 : 0) +
    (intent.brew === "espresso" ? -0.1 : 0) +
    (isRtd(intent) ? 0.06 : 0);

  const drySlope = clamp(ROR_DRY_REF * beanK * kDry, 28, DRY_SLOPE_MAX);
  const mailSlope = clamp(ROR_MAIL_REF * beanK ** 0.5 * kMail, 7, MAIL_SLOPE_MAX);
  const devSlope = clamp(ROR_DEV_REF * kDev, 4, 14);

  const estimatedFc = estimateFirstCrackTemp(intent, adj, densityGL);
  const measured = intent.expectFc != null && Number.isFinite(intent.expectFc);
  const fcTemp = clampFirstCrackTemp(measured ? intent.expectFc! : estimatedFc, dropTemp, measured ? "measured" : "estimate");

  let dry = ((YELLOW_TEMP - CHARGE_TEMP) / drySlope) * 60 + adj.dryingS * 0.35;
  let maillard = ((fcTemp - YELLOW_TEMP) / mailSlope) * 60 + adj.midS * 0.35;
  // The mid-phase adjustment (adj.midS) may not push the effective slope past MAIL_SLOPE_MAX.
  maillard = Math.max(clamp(maillard, 100, 340), ((fcTemp - YELLOW_TEMP) / MAIL_SLOPE_MAX) * 60);
  // Smooth RoR: the declining design RoR falls by ~0.037 × (A1 − A2) °C/min per 2 s between peak and
  // yellow, so dehydration may not outrun the Maillard average by more than ~26 °C/min (Kaffe heuristic).
  const mailAvg = ((fcTemp - YELLOW_TEMP) / maillard) * 60;
  dry = Math.max(dry, ((YELLOW_TEMP - CHARGE_TEMP) / (mailAvg + DRY_OVER_MAIL_C)) * 60);
  dry = clamp(dry, 85, 230);

  const drop = Math.max(fcTemp + MEASURED_FC_BELOW_DROP_C, dropTemp);
  let development = ((drop - fcTemp) / devSlope) * 60 + adj.developmentS * 0.35;
  const preTotal = dry + maillard;
  const targetDtr = clamp(
    0.2 +
      (intent.roastStyle === "dark" ? 0.035 : 0) +
      (intent.roastStyle === "light" ? -0.015 : 0) +
      (intent.brew === "espresso" ? 0.02 : 0) +
      (intent.brew === "filter" && intent.roastStyle === "light" ? -0.015 : 0) +
      0.025 * heavy -
      0.03 * volatile,
    0.15,
    0.27,
  );
  const light = intent.roastStyle === "light";
  let dtrDev = 0;
  // Longest development that still holds the RoR floor, every style (docs §4).
  const rorFcEst = 0.6 * mailSlope;
  const need = Math.max(DEV_ROR_FLOOR, Math.min(0.55 * rorFcEst, 10));
  const maxDev = ((drop - fcTemp) / need) * 60;
  if (light) {
    // Light: development by RoR (docs §4); volatile goals shorten it, heavy goals cannot lengthen
    // it past the floor.
    development = clamp(maxDev + adj.developmentS * 0.35, MIN_LIGHT_DEVELOPMENT_S, Math.max(MIN_LIGHT_DEVELOPMENT_S, Math.min(220, maxDev)));
  } else {
    dtrDev = (targetDtr * preTotal) / (1 - targetDtr);
    // DTR blend, held between the style minimum and the RoR-floor cap. When the drop is too near
    // crack for both (a locked level), the shorter development wins, never under 60 s.
    const hi = Math.min(220, Math.max(MIN_DEVELOPMENT_S, maxDev));
    const lo = Math.min(minDevForStyle(intent.roastStyle), hi);
    development = clamp(devRef ? devRef.devS + devRef.flavorDevS : 0.4 * development + 0.6 * dtrDev, lo, hi);
  }

  const startS = 7;
  const fcS = startS + dry + maillard;
  // Non-light: the DTR stretch (fcS / (1 − DTR)) applies only while development stays within the floor.
  const endS = clamp(
    light || devRef ? fcS + development : Math.max(fcS + development, Math.min(fcS / (1 - targetDtr), fcS + maxDev)),
    330,
    780,
  );
  return {
    family: pickRoastFamilyFromTotal(endS),
    startS,
    dryS: startS + dry,
    fcS,
    endS,
    dtr: (endS - fcS) / endS,
    fcTemp: Number(estimatedFc.toFixed(1)),
    drySlope: Number(drySlope.toFixed(1)),
    mailSlope: Number(mailSlope.toFixed(1)),
    devSlope: Number(devSlope.toFixed(1)),
  };
}
