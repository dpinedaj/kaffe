import { expandCurve, formatClock, levelToTemp, lightDoseRef, rebuildFromAnchors, rorSeries, sampleAtTime, thermalDose, timeAtValue } from "./curve";
import { synthesizeRoast, type SynthResult } from "./rorSynth";
import {
  flavorById,
  originById,
  varietyById,
  STYLES,
  type BeanSize,
  type BrewId,
  type DensityClass,
  type FlavorId,
  type OriginInfo,
  type ProcessId,
  type RoastStyleId,
  type VarietyInfo,
} from "./knowledge";
import { encodeKpro, parseKpro, type BezierSegment, type CurveData, type KproProfile, type Point } from "./kpro";
import { BASELINE_KPRO } from "./template";

export interface FlavorPick {
  id: FlavorId;
  weight: number;
}

export type ZoneId = "zone1" | "zone2" | "zone3";
export const ZONE_IDS: ZoneId[] = ["zone1", "zone2", "zone3"];
export type ZoneRole = "drying" | "maillard" | "into-fc" | "after-fc";

export const ZONE_SLOT_META: Record<ZoneId, { title: string; defaultRole: ZoneRole }> = {
  zone1: { title: "Zone 1 · early", defaultRole: "drying" },
  zone2: { title: "Zone 2 · into crack", defaultRole: "into-fc" },
  zone3: { title: "Zone 3 · after crack", defaultRole: "after-fc" },
};

export const ZONE_ROLE_META: Record<ZoneRole, { label: string; hint: string }> = {
  drying: {
    label: "Drying stall",
    hint: "Endothermic water loss. Extra RoR so the front does not stall before yellow.",
  },
  maillard: {
    label: "Maillard / color change",
    hint: "Color-change dip. Hold RoR so sugars brown without baking.",
  },
  "into-fc": {
    label: "Into first crack",
    hint: "Optional. Rao: enter crack already decelerating. Kaffe does not auto-add this.",
  },
  "after-fc": {
    label: "Flick brake",
    hint: "Negative boost that finishes before first crack (Kaffelogic guidance) so the run-up does not flick. Use only if the roast runs away.",
  },
};

export interface ZoneIntent {
  enabled: boolean;
  startS: number;
  endS: number;
  boost: number;
  kp: number;
  kd: number;
  role?: ZoneRole;
  reason?: string;
  /** i18n key for `reason`, so the UI can show it in the current language. */
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
}

export type ZoneSet = Record<ZoneId, ZoneIntent>;
export type RoastFamily = "nordic" | "classic" | "slow";
/** When the cup is meant to be drunk. Rest = degas 3–5 days; RTD = drink 1–3 days. */
export type DrinkPlan = "rest" | "rtd";

export interface RoastIntent {
  originId: string;
  varietyId: string;
  process: ProcessId;
  altitudeM: number;
  moisture?: number;
  /** Settled bulk density (g/L). Ignored while autoDensity is on. */
  densityGL?: number;
  /** Beans weighed into the density vessel (g). Used with densityVolumeMl. */
  densityMassG?: number;
  /** Vessel volume (mL). g/L = mass / (volume/1000). */
  densityVolumeMl?: number;
  /** When true (default), density follows altitude. Turn off after a measured reading. */
  autoDensity?: boolean;
  /** Probe temperature for expect_fc. When omitted, estimated from bean + flavor. */
  expectFc?: number;
  /** When true (default), boost windows are inferred from bean, flavor, drink plan, and design RoR. */
  autoZones?: boolean;
  zones?: ZoneSet;
  /** Rest (default) peaks at 3–5 days. RTD is drinkable from day 1. */
  drinkPlan?: DrinkPlan;
  brew: BrewId;
  roastStyle: RoastStyleId;
  autoLevel: boolean;
  level: number;
  flavors: FlavorPick[];
  name?: string;
  /** When set, the roast curve is taken from these anchors and flavors are inferred. */
  manualAnchors?: Point[];
}

export interface Adjustment {
  fcTemp: number;
  preheatW: number;
  dryingS: number;
  midS: number;
  developmentS: number;
  fanRpm: number;
}

export interface AdjustmentBreakdown {
  origin: Adjustment;
  variety: Adjustment;
  moisture: Adjustment;
  density: Adjustment;
  flavor: Adjustment;
  total: Adjustment;
}

export interface GeneratedRoast {
  profile: KproProfile;
  kproText: string;
  breakdown: AdjustmentBreakdown;
  firstCrackTemp: number;
  autoFirstCrackTemp: number;
  firstCrackTime: number;
  densityClass: DensityClass;
  densitySource: "measured" | "altitude";
  resolvedDensityGL: number;
  zones: ZoneSet;
  totalTime: number;
  dtr: number;
  /** Arrhenius-weighted seconds above 150 °C up to drop (Kaffe heuristic, see docs §4). */
  thermalDose: number;
  /** thermalDose / dose of KL's Nordic baseline at level 2.0 (the "lighter band" edge). */
  doseRatio: number;
  /** False when a Light curve still exceeds the 1.15× dose cap (e.g. a measured crack close to the drop, or body goals). */
  doseCapMet: boolean;
  /** True when the unmet cap comes from body / deep-sweet goals (Studio explains it). */
  doseHeavyGoal: boolean;
  dryTime: number;
  mailTime: number;
  devTime: number;
  drySlope: number;
  mailSlope: number;
  devSlope: number;
  preheatPower: number;
  roastPoly: Point[];
  rorPoly: Point[];
  fanPoly: Point[];
  curveName: string;
  inferredFlavors: FlavorPick[];
  manual: boolean;
  family: RoastFamily;
}

const ZERO: Adjustment = {
  fcTemp: 0,
  preheatW: 0,
  dryingS: 0,
  midS: 0,
  developmentS: 0,
  fanRpm: 0,
};

function add(a: Adjustment, b: Adjustment): Adjustment {
  return {
    fcTemp: a.fcTemp + b.fcTemp,
    preheatW: a.preheatW + b.preheatW,
    dryingS: a.dryingS + b.dryingS,
    midS: a.midS + b.midS,
    developmentS: a.developmentS + b.developmentS,
    fanRpm: a.fanRpm + b.fanRpm,
  };
}

function scale(a: Adjustment, w: number): Adjustment {
  return {
    fcTemp: a.fcTemp * w,
    preheatW: a.preheatW * w,
    dryingS: a.dryingS * w,
    midS: a.midS * w,
    developmentS: a.developmentS * w,
    fanRpm: a.fanRpm * w,
  };
}

export const FLAVOR_DELTA: Record<FlavorId, Adjustment> = {
  fruity: { fcTemp: -1, preheatW: 18, dryingS: -4, midS: -8, developmentS: -18, fanRpm: 80 },
  lightSweet: { fcTemp: 0, preheatW: 8, dryingS: -2, midS: 4, developmentS: -6, fanRpm: 0 },
  deepSweet: { fcTemp: 1, preheatW: -6, dryingS: 4, midS: 12, developmentS: 10, fanRpm: -100 },
  bright: { fcTemp: -1.5, preheatW: 16, dryingS: -6, midS: -6, developmentS: -14, fanRpm: 120 },
  juicy: { fcTemp: -0.5, preheatW: 10, dryingS: -2, midS: 2, developmentS: -8, fanRpm: 40 },
  winey: { fcTemp: 0, preheatW: 4, dryingS: 8, midS: 4, developmentS: -6, fanRpm: 0 },
  floral: { fcTemp: -2, preheatW: 12, dryingS: -3, midS: -10, developmentS: -16, fanRpm: 80 },
  body: { fcTemp: 1.5, preheatW: -4, dryingS: 6, midS: 10, developmentS: 14, fanRpm: -180 },
  clean: { fcTemp: 0, preheatW: 6, dryingS: 0, midS: -2, developmentS: -4, fanRpm: 40 },
  balance: { fcTemp: 0, preheatW: 2, dryingS: 0, midS: 0, developmentS: 0, fanRpm: 0 },
};

/** Hard-bean charge: more energy, longer dry, modest extra air. Matches origin.density === "hard". */
export const HARD_DENSITY_ADJ: Adjustment = {
  fcTemp: 0,
  preheatW: 10,
  dryingS: 3,
  midS: 0,
  developmentS: 0,
  fanRpm: 50,
};

/** Soft-bean charge: gentler front, more fan so the porous surface does not scorch. */
export const SOFT_DENSITY_ADJ: Adjustment = {
  fcTemp: 0,
  preheatW: -20,
  dryingS: -8,
  midS: 0,
  developmentS: 0,
  fanRpm: 200,
};

/** Typical settled bulk density for mid-altitude washed Arabica (g/L ≈ kg/m³). */
export const REFERENCE_DENSITY_GL = 680;
export const DENSITY_SOFT_GL = 620;
export const DENSITY_HARD_GL = 740;

export function classifyDensity(gPerL: number): DensityClass {
  if (gPerL < 650) return "soft";
  if (gPerL >= 710) return "hard";
  return "medium";
}

export function inferredDensityClass(origin: OriginInfo, altitudeM: number): DensityClass {
  if (origin.density !== "medium") return origin.density;
  if (altitudeM >= 1800) return "hard";
  if (altitudeM < 1300) return "soft";
  return "medium";
}

/**
 * Estimate settled bulk density from growing elevation.
 * Nepal 2021 (IJHAF): ~620 kg/m³ at 800–900 m, ~688 kg/m³ at 1400–1500 m.
 * Slope ≈ 0.11 g/L per metre. Specialty bulk ranges sit a little higher
 * (Brazil ~660–720, highland Ethiopia ~710–780), so the line is anchored at
 * 640 g/L @ 850 m, then nudged by origin/variety hardness.
 */
export function densityFromAltitude(altitudeM: number, origin?: OriginInfo, variety?: VarietyInfo): number {
  const alt = Math.max(700, Math.min(2600, altitudeM));
  let g = 640 + (alt - 850) * 0.11;
  if (origin?.density === "hard") g += 10;
  if (origin?.density === "soft") g -= 10;
  if (variety && variety.id !== "unknown") {
    if (variety.density === "hard") g += 6;
    if (variety.density === "soft") g -= 6;
  }
  return Math.round(Math.max(600, Math.min(780, g)));
}

export function isAutoDensity(intent: RoastIntent): boolean {
  if (intent.autoDensity === false) return false;
  if (intent.autoDensity === true) return true;
  return intent.densityGL == null && (intent.densityMassG == null || intent.densityVolumeMl == null);
}

/** Settled bulk density from a filled vessel: grams of green ÷ litres. */
export function densityFromVessel(massG?: number, volumeMl?: number): number | undefined {
  if (massG == null || volumeMl == null || !Number.isFinite(massG) || !Number.isFinite(volumeMl)) return undefined;
  if (massG <= 0 || volumeMl <= 0) return undefined;
  return Math.round(Math.max(560, Math.min(800, (massG / volumeMl) * 1000)));
}

export function measuredDensityGL(intent: RoastIntent): number | undefined {
  if (isAutoDensity(intent)) return undefined;
  const fromVessel = densityFromVessel(intent.densityMassG, intent.densityVolumeMl);
  if (fromVessel != null) return fromVessel;
  if (intent.densityGL != null && Number.isFinite(intent.densityGL)) {
    return Math.max(560, Math.min(800, intent.densityGL));
  }
  return undefined;
}

export function resolveDensityGL(intent: RoastIntent, origin: OriginInfo, variety: VarietyInfo): number {
  return measuredDensityGL(intent) ?? densityFromAltitude(intent.altitudeM, origin, variety);
}

/**
 * Measured bulk density → heat. Denser seed needs more charge and a longer dry;
 * softer seed needs less preheat and more fan. Interpolated around 680 g/L so
 * 620 ≈ current soft origin and 740 ≈ current hard origin.
 */
export function densityAdjustment(densityGL?: number): Adjustment {
  if (densityGL == null || !Number.isFinite(densityGL)) return { ...ZERO };
  const d = Math.max(560, Math.min(800, densityGL));
  if (Math.abs(d - REFERENCE_DENSITY_GL) < 8) return { ...ZERO };
  if (d > REFERENCE_DENSITY_GL) {
    const t = Math.min(1.25, (d - REFERENCE_DENSITY_GL) / (DENSITY_HARD_GL - REFERENCE_DENSITY_GL));
    return scale(HARD_DENSITY_ADJ, t);
  }
  const t = Math.min(1.25, (REFERENCE_DENSITY_GL - d) / (REFERENCE_DENSITY_GL - DENSITY_SOFT_GL));
  return scale(SOFT_DENSITY_ADJ, t);
}

function originAdjustment(process: ProcessId, brew: BrewId): Adjustment {
  let adj: Adjustment = { ...ZERO };
  if (process === "washed") adj = add(adj, { ...ZERO, dryingS: -6, midS: -4, developmentS: -4, fcTemp: -0.5 });
  if (process === "natural") adj = add(adj, { ...ZERO, fcTemp: 0.3, dryingS: 4, midS: 4, fanRpm: 80 });
  if (process === "anaerobic") adj = add(adj, { ...ZERO, dryingS: 6, developmentS: -8 });
  if (process === "honey") adj = add(adj, { ...ZERO, midS: 6, developmentS: 2 });
  if (brew === "filter") adj = add(adj, { ...ZERO, developmentS: -6 });
  if (brew === "espresso") adj = add(adj, { ...ZERO, developmentS: 8, midS: 4 });
  if (brew === "cupping") adj = add(adj, { ...ZERO, developmentS: 4, fcTemp: 0.5 });
  return adj;
}

export function varietyAdjustment(variety: VarietyInfo): Adjustment {
  return { ...variety.roast };
}

/** Typical export green is ~10–12%. 11% is the no-op reference. */
export const REFERENCE_MOISTURE = 11;

export function moistureAdjustment(moisture?: number): Adjustment {
  if (moisture == null || !Number.isFinite(moisture)) return { ...ZERO };
  const pct = Math.max(6, Math.min(16, moisture));
  const d = pct - REFERENCE_MOISTURE;
  if (Math.abs(d) < 0.05) return { ...ZERO };
  return {
    fcTemp: 0,
    preheatW: Math.round(d * 18),
    dryingS: Math.round(d * 10),
    midS: Math.round(d * 2),
    developmentS: Math.round(d * -1),
    fanRpm: Math.round(d * 50),
  };
}

export function offZone(role?: ZoneRole): ZoneIntent {
  return { enabled: false, startS: 0, endS: 0, boost: 0, kp: 1, kd: 1, role };
}

const VOLATILE_FLAVORS: FlavorId[] = ["floral", "fruity", "bright", "juicy"];
const HEAVY_FLAVORS: FlavorId[] = ["body", "deepSweet"];

function flavorMass(intent: RoastIntent, ids: FlavorId[]): number {
  return intent.flavors.filter((f) => ids.includes(f.id)).reduce((s, f) => s + f.weight, 0);
}

export function drinkPlanOf(intent: RoastIntent): DrinkPlan {
  return intent.drinkPlan === "rtd" ? "rtd" : "rest";
}

export function isRtd(intent: RoastIntent): boolean {
  return drinkPlanOf(intent) === "rtd";
}

function clampBoost(n: number, lo: number, hi: number): number {
  return Math.round(Math.max(lo, Math.min(hi, n)) * 2) / 2;
}

export function zoneTemplate(role: ZoneRole, firstCrackTime: number, totalTime: number, boost?: number): ZoneIntent {
  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  if (role === "drying") {
    return { enabled: true, startS: 60, endS: Math.round(Math.min(150, fc - 45)), boost: boost ?? 2, kp: 1, kd: 1, role };
  }
  if (role === "maillard") {
    return { enabled: true, startS: 150, endS: Math.round(Math.max(165, fc - 28)), boost: boost ?? 2, kp: 1, kd: 1, role };
  }
  if (role === "into-fc") {
    return {
      enabled: true,
      startS: Math.round(Math.max(90, fc - 20)),
      endS: Math.round(Math.min(end, fc)),
      boost: boost ?? 3,
      kp: 1,
      kd: 1,
      role,
    };
  }
  const b = boost ?? -3;
  if (b < 0) {
    /**
     * Kaffelogic: finish any negative boost before first crack. The crack itself is
     * endothermic, so a brake running through it can crash RoR. Damp the run-up instead.
     */
    const brakeEnd = Math.round(Math.max(60, fc - 3));
    return {
      enabled: true,
      startS: Math.round(Math.max(45, fc - 45)),
      endS: brakeEnd,
      boost: b,
      kp: 1,
      kd: 1,
      role,
    };
  }
  const afterStart = Math.round(Math.max(fc + 12, Math.min(end - 12, fc + 15)));
  return {
    enabled: true,
    startS: afterStart,
    endS: Math.round(Math.max(afterStart + 12, end)),
    boost: b,
    kp: 1,
    kd: 1,
    role,
  };
}

function levelHeadroomC(dropTemp: number | undefined, fcTemp: number | undefined): number | null {
  if (dropTemp == null || fcTemp == null || !Number.isFinite(dropTemp) || !Number.isFinite(fcTemp)) return null;
  return dropTemp - fcTemp;
}

/**
 * Infer boosts from bean physics + flavor + the design RoR — not a blanket FC lift.
 *
 * KL (Chris Hilder): a boost is °C/min added to RoR-error to pre-empt endotherm/exotherm.
 * Official Nordic uses a short +3 into crack; Kaffe does not copy that on Rest. Nano logs
 * showed it raising crack temperature. Rao: enter crack already decelerating; do not slam
 * heat at FC. Rest may still add drying / Maillard +boost, and −boost after crack if the
 * design RoR is still hot. You can add an into-crack zone by hand.
 *
 * RTD (KL core / Fnq): a RoR step after drying–Maillard plus sustained energy through
 * first crack (“T through FC”) to force CO₂ out so the cup is drinkable in 1–3 days.
 * Rest profiles do not drive through crack — CO₂ stays in the seed and the cup
 * peaks after 3–5 days of degassing.
 */
export function suggestedZones(
  firstCrackTime: number,
  totalTime: number,
  intent: RoastIntent,
  rorPoly: Point[] = [],
  densityClass: DensityClass = "medium",
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  if (isRtd(intent)) return suggestedRtdZones(firstCrackTime, totalTime, intent, densityClass, dropTemp, fcTemp);

  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  const moisture = intent.moisture;
  const volatile = flavorMass(intent, VOLATILE_FLAVORS);
  const heavy = flavorMass(intent, HEAVY_FLAVORS);
  const rorFc = sampleAtTime(rorPoly, fc) ?? 10;

  let dryScore = 0;
  if (moisture != null && moisture >= 12.5) dryScore += 3;
  else if (moisture != null && moisture >= 12) dryScore += 1.5;
  if (densityClass === "hard" && (intent.process === "natural" || intent.process === "anaerobic")) dryScore += 1;
  const zone1Dry =
    dryScore >= 2
      ? {
          ...zoneTemplate("drying", fc, end, clampBoost(2 + ((moisture ?? 11) - 11) * 0.5, 2, 4)),
          reason:
            moisture != null && moisture >= 12
              ? `Wet green (${moisture}%). Extra RoR while water leaves so drying does not stall.`
              : "Dense natural/anaerobic lot. Extra RoR through the wet front.",
          reasonKey: moisture != null && moisture >= 12 ? "zoneWhy.dryWet" : "zoneWhy.dryDense",
          reasonVars: { m: moisture ?? 11 },
        }
      : null;

  let mailScore = 0;
  if (intent.process === "honey") mailScore += 2;
  if (heavy >= 0.6) mailScore += 2;
  if (intent.roastStyle === "medium" && heavy >= 0.4) mailScore += 1;
  const zone1Mail =
    !zone1Dry && mailScore >= 2
      ? {
          ...zoneTemplate("maillard", fc, end, 2),
          reason:
            heavy >= 0.6
              ? "Body / deep-sweet goal. Hold RoR through color change so sugars brown without a stall."
              : "Honey process. Color-change dip — a small +boost keeps Maillard moving.",
          reasonKey: heavy >= 0.6 ? "zoneWhy.mailBody" : "zoneWhy.mailHoney",
        }
      : null;

  const zone2 = offZone("into-fc");

  let afterScore = 0;
  if (intent.roastStyle === "dark") afterScore += 2;
  if (intent.brew === "espresso") afterScore += 1.5;
  if (heavy >= 0.6) afterScore += 1.5;
  if (rorFc > 13) afterScore += 2;
  if (intent.process === "natural" && (intent.roastStyle === "dark" || intent.brew === "espresso")) afterScore += 1;
  if (intent.roastStyle === "light" || volatile >= 0.8) afterScore -= 3;
  let afterBoost = -2;
  if (intent.roastStyle === "dark") afterBoost -= 1;
  if (intent.brew === "espresso") afterBoost -= 1;
  if (rorFc > 14) afterBoost -= 2;
  const zone3 =
    afterScore >= 3
      ? {
          ...zoneTemplate("after-fc", fc, end, clampBoost(afterBoost, -6, -2)),
          reason: [
            intent.roastStyle === "dark" ? "Dark finish" : null,
            intent.brew === "espresso" ? "espresso" : null,
            heavy >= 0.6 ? "body/sweetness" : null,
            rorFc > 13 ? `hot design RoR ${rorFc.toFixed(1)} °C/min at crack` : null,
          ]
            .filter(Boolean)
            .join(", ")
            .replace(/^./, (c) => c.toUpperCase()) +
            ". Negative boost that ends just before first crack, so a hot run-up does not flick — Kaffelogic says to finish negative boosts before crack onset.",
          reasonKey: "zoneWhy.brake",
          reasonVars: { ror: rorFc.toFixed(1) },
        }
      : offZone("after-fc");

  return {
    zone1: zone1Dry ?? zone1Mail ?? offZone("drying"),
    zone2,
    zone3,
  };
}

/**
 * Official RTD profiles (and Fnq’s write-up of RTD 1500–2000) put a RoR step
 * right after drying/Maillard, then keep energy on through first crack so CO₂
 * leaves during the roast. Nano only has three slots, so after-crack negative
 * boost is skipped — that would hold gas in, which is the Rest idea.
 */
function suggestedRtdZones(
  firstCrackTime: number,
  totalTime: number,
  intent: RoastIntent,
  densityClass: DensityClass,
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  const moisture = intent.moisture;
  let dryScore = 0;
  if (moisture != null && moisture >= 12.5) dryScore += 3;
  else if (moisture != null && moisture >= 12) dryScore += 1.5;
  if (densityClass === "hard" && (intent.process === "natural" || intent.process === "anaerobic")) dryScore += 1;
  const zone1Dry =
    dryScore >= 2
      ? {
          ...zoneTemplate("drying", fc, end, clampBoost(2 + ((moisture ?? 11) - 11) * 0.5, 2, 4)),
          reason:
            moisture != null && moisture >= 12
              ? `Wet green (${moisture}%). RTD still dries first so the later CO₂ step has a stable front.`
              : "Dense natural/anaerobic lot. Extra RoR through the wet front before the RTD step.",
          reasonKey: moisture != null && moisture >= 12 ? "zoneWhy.rtdDryWet" : "zoneWhy.rtdDryDense",
          reasonVars: { m: moisture ?? 11 },
        }
      : null;

  const altNudge = intent.altitudeM >= 1800 || densityClass === "hard" ? 0.5 : 0;
  const mailBoost = clampBoost(2.5 + altNudge, 2, 4);
  const headroom = levelHeadroomC(dropTemp, fcTemp);
  const tightLevel = headroom != null && headroom < FC_BELOW_DROP_C + 1.5;
  const intoBoost = tightLevel ? 2 : clampBoost(3 + (densityClass === "hard" ? 0.5 : 0), 2, 4);
  const mailStart = zone1Dry ? Math.round(zone1Dry.endS) : 90;
  const mailEnd = Math.round(Math.max(mailStart + 24, Math.min(fc - 28, mailStart + 180)));
  const zoneMail: ZoneIntent = {
    enabled: true,
    startS: mailStart,
    endS: mailEnd,
    boost: mailBoost,
    kp: 1,
    kd: 1,
    role: "maillard",
    reason:
      "RTD RoR step after drying/Maillard (see KL RTD 1500–2000). Extra °C/min here moves CO₂ out so the cup is ready in 1–3 days, not 3–5.",
    reasonKey: "zoneWhy.rtdMail",
  };
  const intoStart = Math.round(Math.min(Math.max(mailEnd, fc - 32), fc - 8));
  const intoEnd = tightLevel ? fc : Math.round(Math.min(end, Math.max(intoStart + 16, fc + 12)));
  const zoneInto: ZoneIntent = {
    enabled: true,
    startS: intoStart,
    endS: Math.max(intoStart + 12, intoEnd),
    boost: intoBoost,
    kp: 1,
    kd: 1,
    role: "into-fc",
    reason: tightLevel
      ? "RTD through-crack energy, truncated at first crack so the roast-level drop still has a 4 °C band."
      : "RTD “T through crack”: keep energy on into first crack. Forces remaining CO₂ out and flattens the dip/flick. Rest profiles do this much less.",
    reasonKey: tightLevel ? "zoneWhy.rtdIntoTight" : "zoneWhy.rtdInto",
  };

  if (zone1Dry) return { zone1: zone1Dry, zone2: zoneMail, zone3: zoneInto };
  return { zone1: zoneMail, zone2: zoneInto, zone3: offZone("after-fc") };
}

export function resolveZones(
  intent: RoastIntent,
  firstCrackTime: number,
  totalTime: number,
  rorPoly: Point[] = [],
  densityClass: DensityClass = "medium",
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  if (intent.autoZones !== false) {
    return suggestedZones(firstCrackTime, totalTime, intent, rorPoly, densityClass, dropTemp, fcTemp);
  }
  return intent.zones ?? suggestedZones(firstCrackTime, totalTime, intent, rorPoly, densityClass, dropTemp, fcTemp);
}

export function zoneFields(zones: ZoneSet): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const id of ZONE_IDS) {
    const z = zones[id];
    const on = z.enabled && z.endS > z.startS;
    raw[`${id}_time_start`] = on ? z.startS.toFixed(1) : "0.0";
    raw[`${id}_time_end`] = on ? z.endS.toFixed(1) : "0.0";
    raw[`${id}_boost`] = on ? z.boost.toFixed(1) : "0.0";
    raw[`${id}_multiplier_Kp`] = (z.kp ?? 1).toFixed(1);
    raw[`${id}_multiplier_Kd`] = (z.kd ?? 1).toFixed(1);
  }
  return raw;
}

export function formatZoneSummary(
  z: ZoneIntent,
  roleLabel: (role: ZoneRole) => string = (r) => ZONE_ROLE_META[r].label,
  off = "off",
): string {
  if (!z.enabled || z.endS <= z.startS) return off;
  const sign = z.boost > 0 ? "+" : "";
  const role = z.role ? `${roleLabel(z.role)} · ` : "";
  return `${role}${formatClock(z.startS)}–${formatClock(z.endS)} · ${sign}${z.boost} °C/min`;
}

/** Two flavor picks share one budget. A single pick keeps its own 0–1 weight. */
export function shareFlavorBudget(picks: FlavorPick[]): FlavorPick[] {
  if (picks.length <= 1) return picks.map((p) => ({ ...p, weight: Math.max(0, Math.min(1, p.weight)) }));
  const live = picks.map((p) => ({ ...p, weight: Math.max(0, p.weight) }));
  const sum = live.reduce((s, p) => s + p.weight, 0);
  if (sum <= 0) return live.map((p, i) => ({ ...p, weight: i === 0 ? 1 : 0 }));
  return live.map((p) => ({ ...p, weight: p.weight / sum }));
}

function flavorAdjustment(picks: FlavorPick[]): Adjustment {
  return shareFlavorBudget(picks).reduce(
    (acc, pick) => add(acc, scale(FLAVOR_DELTA[pick.id], pick.weight)),
    { ...ZERO },
  );
}

function processCode(process: ProcessId): string {
  if (process === "natural") return "NAT";
  if (process === "washed") return "WSH";
  if (process === "honey") return "HNY";
  if (process === "anaerobic") return "AN";
  return "OTH";
}

function brewCode(brew: BrewId): string {
  if (brew === "filter") return "F";
  if (brew === "espresso") return "E";
  if (brew === "cupping") return "C";
  return "O";
}

function styleCode(style: RoastStyleId): string {
  if (style === "light") return "L";
  if (style === "dark") return "D";
  return "M";
}

function roastLevelOf(intent: RoastIntent): number {
  if (!intent.autoLevel) return intent.level;
  return STYLES.find((s) => s.id === intent.roastStyle)?.level ?? intent.level;
}

function originCode(intent: RoastIntent): string {
  const origin = originById(intent.originId);
  return origin.shortCode ?? origin.name.slice(0, 3).toUpperCase();
}

function varietyCode(intent: RoastIntent): string {
  const variety = varietyById(intent.varietyId);
  if (variety.id === "unknown" || !variety.shortCode) return "";
  return variety.shortCode;
}

const KPRO_SHORT_MAX = 17;

function fileSlug(name: string): string {
  const s = name.trim().replace(/\s+/g, "_").replace(/[^A-Za-z0-9._+-]/g, "");
  return (s || "Kaffe").slice(0, 120);
}

/** Human-readable name: brew, process, level, lot, altitude, rest/RTD, and extras. */
export function curveName(intent: RoastIntent): string {
  const variety = varietyById(intent.varietyId);
  const level = roastLevelOf(intent).toFixed(1);
  const lot = [originCode(intent), varietyCode(intent)].filter(Boolean).join("-");
  const flavors = intent.flavors
    .filter((f) => f.weight > 0)
    .map((f) => flavorById(f.id).name.replace(/\s+/g, "-").toLowerCase())
    .join("+");
  const parts = [
    `${brewCode(intent.brew)}-${processCode(intent.process)}`,
    `${styleCode(intent.roastStyle)}${level}`,
    lot,
    `${Math.round(intent.altitudeM)}m`,
    isRtd(intent) ? "RTD" : "Rest",
  ];
  if (flavors) parts.push(flavors);
  if (intent.moisture != null && Number.isFinite(intent.moisture)) {
    parts.push(`${Number(intent.moisture).toFixed(1)}H`);
  }
  const measuredGL = measuredDensityGL(intent);
  if (measuredGL != null) {
    parts.push(`${Math.round(measuredGL)}gL`);
  }
  if (intent.expectFc != null && Number.isFinite(intent.expectFc)) {
    parts.push(`FC${Math.round(intent.expectFc)}`);
  }
  if (variety.beanSize === "large") parts.push("lg");
  if (variety.beanSize === "small") parts.push("sm");
  if (intent.manualAnchors && intent.manualAnchors.length >= 3) parts.push("man");
  return parts.join(" ");
}

/** Nano `profile_short_name` is 17 characters. Pack brew-process-level-lot, RTD if on. */
export function kproShortName(intent: RoastIntent): string {
  const lv = String(Math.round(roastLevelOf(intent) * 10));
  const origin = originCode(intent);
  const vari = varietyCode(intent);
  const head = `${brewCode(intent.brew)}-${processCode(intent.process)}-${styleCode(intent.roastStyle)}${lv}`;
  const tail = isRtd(intent) ? "RTD" : vari;
  const parts = tail ? [head, origin, tail] : [head, origin];
  return parts.join("-").slice(0, KPRO_SHORT_MAX);
}

const ADJ_KEYS: (keyof Adjustment)[] = ["fcTemp", "preheatW", "dryingS", "midS", "developmentS", "fanRpm"];
const FLAVOR_IDS = Object.keys(FLAVOR_DELTA) as FlavorId[];

function dotAdj(a: Adjustment, b: Adjustment): number {
  return ADJ_KEYS.reduce((sum, k) => sum + a[k] * b[k], 0);
}

function normAdj(a: Adjustment): number {
  return Math.sqrt(dotAdj(a, a));
}

export function inferFlavorsFromAdjustment(residual: Adjustment): FlavorPick[] {
  const n = normAdj(residual);
  if (n < 2) return [];
  const ranked = FLAVOR_IDS
    .map((id) => {
      const d = FLAVOR_DELTA[id];
      const dn = normAdj(d);
      const cosine = dn === 0 ? 0 : dotAdj(residual, d) / (n * dn);
      const proj = dn === 0 ? 0 : dotAdj(residual, d) / (dn * dn);
      return { id, cosine, weight: Math.max(0, Math.min(1, proj)) };
    })
    .filter((x) => x.cosine > 0.2 && x.weight > 0.15)
    .sort((a, b) => b.cosine - a.cosine)
    .slice(0, 2);
  return ranked.map((x) => ({ id: x.id, weight: Number(x.weight.toFixed(2)) }));
}

function measureCurve(poly: Point[], fcTemp: number) {
  const dry = timeAtValue(poly, 150) ?? 180;
  const fcTime = timeAtValue(poly, fcTemp) ?? Math.max(dry + 60, poly[Math.floor(poly.length * 0.75)]?.t ?? 380);
  const endT = poly[poly.length - 1]?.t ?? 480;
  const endV = poly[poly.length - 1]?.v ?? 212;
  const early = timeAtValue(poly, 100) ?? 80;
  return { dry, fcTime, endT, endV, early };
}

export function inferAdjustmentFromAnchors(manual: Point[], originAnchors: Point[], originFcTemp: number): Adjustment {
  const man = expandCurve(rebuildFromAnchors(manual));
  const org = expandCurve(rebuildFromAnchors(originAnchors));
  const m = measureCurve(man, originFcTemp);
  const o = measureCurve(org, originFcTemp);
  return {
    fcTemp: Number((((m.endV - o.endV) + (originFcTemp - 204) * 0) * 0.6).toFixed(1)),
    preheatW: Number(((o.early - m.early) * 1.4).toFixed(0)),
    dryingS: Number((m.dry - o.dry).toFixed(0)),
    midS: Number((m.fcTime - m.dry - (o.fcTime - o.dry)).toFixed(0)),
    developmentS: Number((m.endT - m.fcTime - (o.endT - o.fcTime)).toFixed(0)),
    fanRpm: 0,
  };
}

/**
 * Nano 7 fan: Schwartzberg G' high through drying / most of Maillard, then ~10%
 * less air in development. Shape is phase-relative (yellow → FC → drop), blended
 * with the official 10 min clock so it matches KL Washed/Natural v1.1 and the
 * Nordic template — not a crash at first crack.
 */
export const FAN_HOLD_RPM = 14700;
export const FAN_END_RPM = 13200;
/** Official 600 s templates: drop underway by 5:00, low plateau by 9:18. */
export const FAN_HOLD_FRAC = 300 / 600;
export const FAN_LOW_FRAC = 558 / 600;
export const FAN_START_FRAC = 18 / 600;
/** Fraction of Maillard completed before the drop (KL v1.1 / Explorer). */
export const FAN_MAIL_ALPHA = 0.78;
/** Fraction of development elapsed when the low plateau is reached. */
export const FAN_DEV_BETA = 0.72;
const FAN_DROP_CP2_FRAC = (540 - 300) / (558 - 300);
const FAN_MIN = 12000;
const FAN_MAX = 16800;

function clampRpm(n: number): number {
  return Math.round(Math.max(FAN_MIN, Math.min(FAN_MAX, n)));
}

export interface FanCurveInput {
  totalTime: number;
  firstCrackTime: number;
  /** Time to yellow (~150 °C). */
  dryTime?: number;
  /** Uniform Studio-style transform (flavor / density / process / moisture). */
  rpmOffset?: number;
  beanSize?: BeanSize;
  roastStyle?: RoastStyleId;
  drinkPlan?: DrinkPlan;
  process?: ProcessId;
  brew?: BrewId;
  moisture?: number | null;
  densityGL?: number;
  volatileWeight?: number;
  heavyWeight?: number;
}

export interface FanSchedule {
  tStart: number;
  tHold: number;
  tLow: number;
  tEnd: number;
  holdRpm: number;
  endRpm: number;
  /** Maillard fraction before drop. */
  alpha: number;
  /** Development fraction before low plateau. */
  beta: number;
}

function fanEarlyExtra(input: FanCurveInput): number {
  const size = input.beanSize === "large" ? 280 : input.beanSize === "small" ? -40 : 0;
  const moisture = input.moisture != null && Number.isFinite(input.moisture) ? clamp(input.moisture, 6, 16) : REFERENCE_MOISTURE;
  // Extra hold-only air for wet lots: moistureAdjustment already shifts the whole
  // curve; this keeps G' up through drying a little longer without lifting drop RPM.
  const wetHold = Math.round(Math.max(0, moisture - REFERENCE_MOISTURE) * 25);
  return size + wetHold;
}

function fanLateExtra(input: FanCurveInput): number {
  const style = input.roastStyle === "dark" ? -100 : input.roastStyle === "light" ? 80 : 0;
  const rtd = input.drinkPlan === "rtd" ? -80 : 0;
  const espresso = input.brew === "espresso" ? -50 : 0;
  const heavy = -40 * (input.heavyWeight ?? 0);
  const volatile = 25 * (input.volatileWeight ?? 0);
  return Math.round(style + rtd + espresso + heavy + volatile);
}

export function planFanSchedule(input: FanCurveInput): FanSchedule {
  const T = Math.max(180, input.totalTime);
  const tFc = input.firstCrackTime > 40 ? input.firstCrackTime : T * 0.62;
  const tDry =
    input.dryTime != null && input.dryTime > 30 && input.dryTime < tFc - 24
      ? input.dryTime
      : clamp(0.28 * tFc, 50, tFc - 40);
  const moisture = input.moisture != null && Number.isFinite(input.moisture) ? clamp(input.moisture, 6, 16) : REFERENCE_MOISTURE;
  const rho = input.densityGL != null && Number.isFinite(input.densityGL) ? clamp(input.densityGL, 560, 800) : REFERENCE_DENSITY_GL;
  const volatile = input.volatileWeight ?? 0;
  const heavy = input.heavyWeight ?? 0;

  let alpha = FAN_MAIL_ALPHA;
  if (input.roastStyle === "light") alpha -= 0.06;
  if (input.roastStyle === "dark") alpha += 0.06;
  alpha += 0.04 * heavy - 0.05 * volatile;
  if (input.process === "natural" || input.process === "anaerobic") alpha += 0.04;
  if (input.process === "washed") alpha -= 0.02;
  if (input.drinkPlan === "rtd") alpha += 0.05;
  if (input.beanSize === "large") alpha += 0.04;
  if (input.beanSize === "small") alpha -= 0.02;
  alpha += 0.015 * (moisture - REFERENCE_MOISTURE);
  alpha += 0.04 * ((rho - REFERENCE_DENSITY_GL) / 80);
  alpha = clamp(alpha, 0.62, 0.9);

  let beta = FAN_DEV_BETA;
  if (input.roastStyle === "dark") beta += 0.06;
  if (input.roastStyle === "light") beta -= 0.04;
  if (input.drinkPlan === "rtd") beta -= 0.08;
  if (input.brew === "espresso") beta += 0.04;
  beta = clamp(beta, 0.55, 0.85);

  const tStart = Math.max(8, Math.min(22, FAN_START_FRAC * T));
  const tHoldPhase = tDry + alpha * (tFc - tDry);
  const tHoldClock = FAN_HOLD_FRAC * T;
  let tHold = 0.55 * tHoldPhase + 0.45 * tHoldClock;
  tHold = Math.min(tHold, tFc - 20);
  tHold = Math.max(tHold, tDry + 24, tStart + 80);

  let tLow = tFc + beta * (T - tFc);
  tLow = Math.max(tLow, tHold + 75);
  tLow = Math.min(tLow, T - 12);

  const tEnd = T;
  if (!(tStart + 8 < tHold && tHold + 8 < tLow && tLow + 8 < tEnd)) {
    tHold = tStart + (tEnd - tStart) * FAN_HOLD_FRAC;
    tLow = tStart + (tEnd - tStart) * FAN_LOW_FRAC;
    if (tLow >= tEnd - 8) tLow = tEnd - 12;
    if (tHold >= tLow - 40) tHold = Math.max(tStart + 40, tLow - 90);
  }

  const offset = input.rpmOffset ?? 0;
  const holdRpm = clampRpm(FAN_HOLD_RPM + offset + fanEarlyExtra(input));
  const endRpm = clampRpm(Math.min(holdRpm - 700, FAN_END_RPM + offset + fanLateExtra(input)));
  return { tStart, tHold, tLow, tEnd, holdRpm, endRpm, alpha, beta };
}

export function buildOfficialFanCurve(input: FanCurveInput): CurveData {
  const { tStart, tHold, tLow, tEnd, holdRpm: hold, endRpm: end } = planFanSchedule(input);
  const a0 = { t: tStart, v: hold };
  const a1 = { t: tHold, v: hold };
  const a2 = { t: tLow, v: end };
  const a3 = { t: tEnd, v: end };
  const holdSpan = Math.max(1, a1.t - a0.t);
  const dropSpan = Math.max(1, a2.t - a1.t);
  const midLow = (a2.t + a3.t) / 2;

  const segments: BezierSegment[] = [
    {
      start: a0,
      cp1: { t: a0.t + holdSpan * (24 / 282), v: hold },
      cp2: { t: a0.t + holdSpan * (42 / 282), v: hold },
      end: a1,
    },
    {
      start: a1,
      cp1: { t: a1.t, v: end },
      cp2: { t: a1.t + dropSpan * FAN_DROP_CP2_FRAC, v: end },
      end: a2,
    },
    {
      start: a2,
      cp1: { t: midLow, v: end },
      cp2: { t: midLow, v: end },
      end: a3,
    },
  ];
  return { anchors: [a0, a1, a2, a3], segments };
}

export function buildOfficialFanAnchors(input: FanCurveInput): Point[] {
  return buildOfficialFanCurve(input).anchors;
}

/** `endTemp` is drop °C (recommended level), not the last Bézier handle past drop. */
export function inferStyleFromCurve(dtr: number, endTemp: number): RoastStyleId {
  if (endTemp < 211.4 || (dtr < 0.185 && endTemp < 213)) return "light";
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
 */
export const MIN_LIGHT_DEVELOPMENT_S = 36;
export const LIGHT_DEV_ROR_FLOOR = 5;
/** Light dose cap: Kaffe heuristic (docs §4). */
export const LIGHT_DOSE_CAP = 1.15;
export const YELLOW_TEMP = 150;
/** Official Nordic last minute is ~1 °C/min. Cooling is klog roast_end, not this tail. */
const DROP_TAIL_S = 60;
const DROP_TAIL_C = 2;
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

function clamp(n: number, lo: number, hi: number): number {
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
  if (light) {
    // Light: development by RoR (docs §4). Longest dev that still holds the RoR floor; volatile
    // goals shorten it, heavy goals cannot lengthen it past the floor.
    const rorFcEst = 0.6 * mailSlope;
    const need = Math.max(LIGHT_DEV_ROR_FLOOR, Math.min(0.55 * rorFcEst, 10));
    const maxDev = ((drop - fcTemp) / need) * 60;
    development = clamp(maxDev + adj.developmentS * 0.35, MIN_LIGHT_DEVELOPMENT_S, Math.max(MIN_LIGHT_DEVELOPMENT_S, Math.min(220, maxDev)));
  } else {
    dtrDev = (targetDtr * preTotal) / (1 - targetDtr);
    development = clamp(0.4 * development + 0.6 * dtrDev, MIN_DEVELOPMENT_S, 220);
  }

  const startS = 7;
  const fcS = startS + dry + maillard;
  const endS = clamp(light ? fcS + development : Math.max(fcS + development, fcS / (1 - targetDtr)), 330, 780);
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

function applyTempMorph(points: Point[], fcTempDelta: number): Point[] {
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
/** Smallest drop − crack gap (°C): 36 s of development at the 5 °C/min RoR floor needs 3 °C. */
const MIN_DROP_GAP_C = 3;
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
function buildLightCapped(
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
  const make = (st: LightCapState): LightBuild => {
    const dropTemp = levelToTemp(roastLevels, st.level) ?? 210;
    let p = shape(st, dropTemp);
    let build = buildRoastCurve(startV, p, fcTemp, dropTemp);
    // Only shorten development while its RoR is under the floor: max(5, min(0.55 · RoR_FC, 10)).
    p = build.plan;
    const dev = p.endS - p.fcS;
    const avg = ((dropTemp - fcTemp) / dev) * 60;
    const need = Math.max(LIGHT_DEV_ROR_FLOOR, Math.min(0.55 * build.rorFc, 10));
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
      st = { ...st, devScale: MIN_LIGHT_DEVELOPMENT_S / dev0 };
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
  return cur;
}

export function defaultIntent(): RoastIntent {
  return {
    originId: "colombia-antioquia",
    varietyId: "castillo",
    process: "washed",
    altitudeM: 1550,
    brew: "filter",
    roastStyle: "light",
    autoLevel: true,
    autoDensity: true,
    autoZones: true,
    drinkPlan: "rest",
    level: 1.6,
    flavors: [],
  };
}

export function generateProfile(intent: RoastIntent): GeneratedRoast {
  const origin = originById(intent.originId);
  const variety = varietyById(intent.varietyId);
  const style = STYLES.find((s) => s.id === intent.roastStyle) ?? STYLES[0];
  const resolvedDensityGL = resolveDensityGL(intent, origin, variety);
  const originAdj = originAdjustment(intent.process, intent.brew);
  const varietyAdj = varietyAdjustment(variety);
  const moistureAdj = moistureAdjustment(intent.moisture);
  const densityAdj = densityAdjustment(resolvedDensityGL);
  const beanAdj = add(add(add(originAdj, varietyAdj), moistureAdj), densityAdj);
  const base = parseKpro(BASELINE_KPRO, "baseline.kpro");
  let flavorAdj = flavorAdjustment(intent.flavors);
  let total = add(beanAdj, flavorAdj);

  const styleLevel = intent.autoLevel ? style.level : intent.level;
  const estimatedFc = estimateFirstCrackTemp(intent, total, resolvedDensityGL);
  const requestedFc =
    intent.expectFc != null && Number.isFinite(intent.expectFc)
      ? clamp(intent.expectFc, 185, 222)
      : estimatedFc;
  const resolved = resolveDropLevel(base.roastLevels, styleLevel);
  let level = resolved.level;
  let endTemp = resolved.dropTemp;
  const measuredFc = intent.expectFc != null && Number.isFinite(intent.expectFc);
  if (intent.roastStyle === "light" && intent.autoLevel && measuredFc && !(intent.manualAnchors && intent.manualAnchors.length >= 3)) {
    // A measured crack close to the drop leaves no development: raise the level (drop °C) to FC + 2.5.
    while (endTemp < requestedFc + MIN_DROP_GAP_C && level < base.roastLevels.length - 1) {
      level = Math.round((level + 0.1) * 10) / 10;
      endTemp = levelToTemp(base.roastLevels, level) ?? endTemp;
    }
  }

  /**
   * Moisture and density already set the drying / Maillard slopes through k_bean, so
   * their second-count offsets must not be added again when timing the phases. They
   * still move preheat and fan.
   */
  const slopeOnly = (adj: Adjustment): Adjustment => ({
    ...adj,
    dryingS: adj.dryingS - moistureAdj.dryingS - densityAdj.dryingS,
    midS: adj.midS - moistureAdj.midS - densityAdj.midS,
    developmentS: adj.developmentS - moistureAdj.developmentS - densityAdj.developmentS,
  });
  const beanPlan = durationPlan(
    { ...intent, flavors: [], expectFc: undefined },
    variety,
    slopeOnly(beanAdj),
    resolvedDensityGL,
    endTemp,
  );
  const startV = base.roast.anchors[0]?.v ?? 48.8;
  const beanFc = clampFirstCrackTemp(beanPlan.fcTemp, endTemp, "estimate");
  const isManual = Boolean(intent.manualAnchors && intent.manualAnchors.length >= 3);
  const beanAnchors: Point[] = !isManual
    ? []
    : intent.roastStyle === "light"
      ? buildLightCapped(startV, beanPlan, beanFc, base.roastLevels, level, { lockLevel: true }).build.curve.anchors
      : fitAnchorsToPlan(applyTempMorph(base.roast.anchors, beanAdj.fcTemp), beanPlan, beanPlan.fcTemp, endTemp);

  const plan = durationPlan(
    intent.expectFc != null && Number.isFinite(intent.expectFc)
      ? { ...intent, expectFc: requestedFc }
      : { ...intent, expectFc: undefined },
    variety,
    slopeOnly(total),
    resolvedDensityGL,
    endTemp,
  );
  const autoFirstCrackTemp = clampFirstCrackTemp(estimatedFc, endTemp, "estimate");
  let firstCrackTemp = clampFirstCrackTemp(
    requestedFc,
    endTemp,
    intent.expectFc != null && Number.isFinite(intent.expectFc) ? "measured" : "estimate",
  );

  let heavyGoal = false;
  let roastAnchors: Point[];
  let roast: CurveData;
  if (intent.manualAnchors && intent.manualAnchors.length >= 3) {
    roastAnchors = intent.manualAnchors.map((p) => ({ t: p.t, v: p.v }));
    flavorAdj = inferAdjustmentFromAnchors(roastAnchors, beanAnchors, beanPlan.fcTemp);
    total = add(beanAdj, flavorAdj);
    {
      // The drop is the anchor before the ~2 °C tail (not the tail end): read it from there.
      const n = roastAnchors.length;
      const lastV = roastAnchors[n - 1]?.v ?? endTemp;
      const prevV = roastAnchors[n - 2]?.v ?? lastV;
      endTemp = n >= 4 && lastV - prevV >= 0 && lastV - prevV <= 3.5 ? prevV : lastV;
    }
    // Keep the generated Bézier spans the user did not touch; only spans next to a moved anchor
    // are rebuilt (monotone cubic).
    const auto = generateProfile({ ...intent, manualAnchors: undefined }).profile.roast;
    const same = (p: Point, q: Point) => Math.abs(p.t - q.t) < 0.05 && Math.abs(p.v - q.v) < 0.05;
    const rebuilt = rebuildFromAnchors(roastAnchors);
    roast = {
      anchors: rebuilt.anchors,
      segments: rebuilt.segments.map((seg) => {
        const j = auto.segments.findIndex((a) => same(a.start, seg.start) && same(a.end, seg.end));
        return j >= 0 ? auto.segments[j] : seg;
      }),
    };
  } else if (intent.roastStyle === "light") {
    // Flavor-free baseline first (same bean, process, style, brew), then the flavored plan from the
    // same steepening / development state, so flavor deltas stay relative to the baseline.
    const flavorFree = intent.flavors.length === 0;
    let seed: LightCapState | undefined;
    let flavoredPlan = plan;
    if (!flavorFree) {
      const baseIntent = { ...intent, flavors: [], expectFc: measuredFc ? requestedFc : undefined };
      const basePlan = durationPlan(baseIntent, variety, slopeOnly(beanAdj), resolvedDensityGL, endTemp);
      const baseFc = measuredFc ? clampFirstCrackTemp(requestedFc, endTemp, "measured") : clampFirstCrackTemp(basePlan.fcTemp, endTemp, "estimate");
      seed = buildLightCapped(startV, basePlan, baseFc, base.roastLevels, level, { lockLevel: !intent.autoLevel }).state;
      // Flavors move development in seconds relative to the baseline, never past it (docs §8; light
      // is designed by RoR, so heavy goals can only match the baseline, volatile ones shorten it).
      const baseDev = basePlan.endS - basePlan.fcS;
      const dev = clamp(baseDev + flavorAdj.developmentS * 0.35, Math.min(baseDev, MIN_LIGHT_DEVELOPMENT_S), baseDev);
      flavoredPlan = { ...plan, endS: plan.fcS + dev, dtr: dev / (plan.fcS + dev) };
    }
    heavyGoal = flavorMass(intent, HEAVY_FLAVORS) > 0.05;
    const capped = buildLightCapped(startV, flavoredPlan, firstCrackTemp, base.roastLevels, level, {
      seed,
      capX: heavyGoal ? LIGHT_HEAVY_DOSE_CAP : LIGHT_DOSE_CAP,
      lockLevel: !intent.autoLevel,
      follow: !flavorFree,
    });
    if (capped.dropTemp !== endTemp) {
      endTemp = capped.dropTemp;
      level = capped.level;
    }
    roast = capped.build.curve;
    roastAnchors = roast.anchors;
  } else {
    roast = buildRoastCurve(startV, plan, firstCrackTemp, endTemp).curve;
    roastAnchors = roast.anchors;
  }
  const roastPoly = expandCurve(roast);
  const densitySource = isAutoDensity(intent) ? "altitude" : "measured";
  const densityClass = classifyDensity(resolvedDensityGL);
  const totalTime = timeAtValue(roastPoly, endTemp) ?? roastAnchors[roastAnchors.length - 1].t;
  const firstCrackTime = timeAtValue(roastPoly, firstCrackTemp) ?? totalTime * 0.86;
  const rorPoly = rorSeries(roastPoly);
  const zones = resolveZones(intent, firstCrackTime, totalTime, rorPoly, densityClass, endTemp, firstCrackTemp);
  const dryEndTime = timeAtValue(roastPoly, YELLOW_TEMP) ?? firstCrackTime * 0.35;
  const roastEndT = roastAnchors[roastAnchors.length - 1]?.t ?? totalTime;
  const fan = buildOfficialFanCurve({
    totalTime: Math.max(totalTime, roastEndT),
    firstCrackTime,
    dryTime: dryEndTime,
    rpmOffset: total.fanRpm,
    beanSize: variety.beanSize,
    roastStyle: intent.roastStyle,
    drinkPlan: drinkPlanOf(intent),
    process: intent.process,
    brew: intent.brew,
    moisture: intent.moisture,
    densityGL: resolvedDensityGL,
    volatileWeight: flavorMass(intent, VOLATILE_FLAVORS),
    heavyWeight: flavorMass(intent, HEAVY_FLAVORS),
  });
  const dose = thermalDose(roastPoly, totalTime);
  const dtr = totalTime > 0 ? Math.max(0.08, (totalTime - firstCrackTime) / totalTime) : 0.14;
  const phases = measurePhases(roastPoly, firstCrackTemp, endTemp);
  const preheatPower = Math.round(Math.max(700, Math.min(1400, 820 + total.preheatW)));
  const inferredFlavors = intent.manualAnchors ? inferFlavorsFromAdjustment(flavorAdj) : intent.flavors;

  const displayName = intent.name?.trim() || curveName(intent);
  const shortName = (intent.name?.trim() ? fileSlug(intent.name) : kproShortName(intent)).slice(0, 17);
  const flavorsLabel = intent.flavors.map((f) => flavorById(f.id).name).join(" + ") || "bean default";
  const description = [
    `${origin.name} · ${variety.name} · ${intent.process} · ${intent.altitudeM}m${
      intent.moisture != null ? ` · ${intent.moisture}% H₂O` : ""
    } · ${Math.round(resolvedDensityGL)} g/L · ${intent.brew} · ${intent.roastStyle}`,
    `Flavor: ${flavorsLabel}`,
    isRtd(intent)
      ? "Cup: RTD — brew 1–3 days. RoR step after Maillard and +boost through first crack to drive CO₂ out in the roast (KL core RTD / Fnq). Flavour drops hard around day 4."
      : "Cup: Rest — peak 3–5 days after roast. No into-crack +boost; CO₂ degasses in the bag, not in the machine (KL core Rest).",
    `Plan: level ${level.toFixed(1)} · DTR ${(dtr * 100).toFixed(1)} % (for "Dial in using DTR") · FC ~${formatClock(firstCrackTime)} at ${firstCrackTemp.toFixed(1)} °C · end ~${formatClock(totalTime)}.`,
    `Generated by Kaffe for Nano 7.`,
  ].join("\n");

  const profile: KproProfile = {
    ...base,
    name: shortName,
    fileName: `${fileSlug(displayName)}.kpro`,
    designer: "Kaffe",
    description,
    roast,
    fan,
    raw: {
      ...base.raw,
      profile_short_name: shortName,
      profile_designer: "Kaffe",
      recommended_level: level.toFixed(1),
      preheat_power: preheatPower.toFixed(1),
      roast_required_power: String(Math.max(preheatPower, 1100)),
      expect_fc: firstCrackTemp.toFixed(1),
      expect_colrchange: YELLOW_TEMP.toFixed(1),
      roast_min_desired_rate_of_rise: minDesiredRor(rorPoly, (roastPoly[0]?.t ?? 7) + 20, totalTime).toFixed(1),
      ...zoneFields(zones),
    },
  };

  return {
    profile,
    kproText: encodeKpro(profile),
    breakdown: { origin: originAdj, variety: varietyAdj, moisture: moistureAdj, density: densityAdj, flavor: flavorAdj, total },
    firstCrackTemp,
    autoFirstCrackTemp,
    firstCrackTime,
    totalTime,
    dtr,
    thermalDose: dose,
    doseRatio: dose / lightDoseRef(),
    doseCapMet: intent.roastStyle !== "light" || dose <= LIGHT_DOSE_CAP * lightDoseRef() + 1e-6,
    doseHeavyGoal: heavyGoal,
    dryTime: phases.dryTime,
    mailTime: phases.mailTime,
    devTime: phases.devTime,
    drySlope: phases.drySlope,
    mailSlope: phases.mailSlope,
    devSlope: phases.devSlope,
    preheatPower,
    roastPoly,
    rorPoly,
    fanPoly: expandCurve(fan),
    curveName: displayName,
    inferredFlavors,
    manual: Boolean(intent.manualAnchors?.length),
    densityClass,
    densitySource,
    resolvedDensityGL,
    zones,
    family: pickRoastFamilyFromTotal(totalTime),
  };
}

export function downloadText(filename: string, text: string, type = "text/plain"): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function signed(n: number, unit: string, digits = 0): string {
  const v = Number(n.toFixed(digits));
  const abs = Math.abs(v);
  const shown = digits === 0 ? String(Math.round(abs)) : abs.toFixed(digits);
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${shown}${unit}`;
}
