/**
 * Light, dependency-free-ish half of the roast intent: the intent type, its default,
 * density helpers and the curve name. Brew-only code imports from here so it does not
 * pull in the roast model (generate.ts, curve.ts, rorSynth, template, kpro encode).
 */
import {
  flavorById,
  originById,
  varietyById,
  STYLES,
  type BrewId,
  type DensityClass,
  type OriginInfo,
  type ProcessId,
  type RoastStyleId,
  type VarietyInfo,
} from "./knowledge";
import type { Point } from "./kpro";
import type { FlavorPick, ZoneSet } from "./roastTypes";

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

export function drinkPlanOf(intent: RoastIntent): DrinkPlan {
  return intent.drinkPlan === "rtd" ? "rtd" : "rest";
}

export function isRtd(intent: RoastIntent): boolean {
  return drinkPlanOf(intent) === "rtd";
}

export function processCode(process: ProcessId): string {
  if (process === "natural") return "NAT";
  if (process === "washed") return "WSH";
  if (process === "honey") return "HNY";
  if (process === "anaerobic") return "AN";
  return "OTH";
}

export function brewCode(brew: BrewId): string {
  if (brew === "filter") return "F";
  if (brew === "espresso") return "E";
  if (brew === "cupping") return "C";
  return "O";
}

export function styleCode(style: RoastStyleId): string {
  if (style === "light") return "L";
  if (style === "dark") return "D";
  return "M";
}

export function roastLevelOf(intent: RoastIntent): number {
  if (!intent.autoLevel) return intent.level;
  return STYLES.find((s) => s.id === intent.roastStyle)?.level ?? intent.level;
}

export function originCode(intent: RoastIntent): string {
  const origin = originById(intent.originId);
  return origin.shortCode ?? origin.name.slice(0, 3).toUpperCase();
}

export function varietyCode(intent: RoastIntent): string {
  const variety = varietyById(intent.varietyId);
  if (variety.id === "unknown" || !variety.shortCode) return "";
  return variety.shortCode;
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
