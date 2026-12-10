import { type DensityClass } from "../../../shared/lib/knowledge";
import { type KproProfile, type Point } from "../../../shared/lib/kpro";
import { type FlavorPick, type ZoneSet } from "../../../shared/lib/roastTypes";

export type RoastFamily = "nordic" | "classic" | "slow";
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
  /** True when a medium/dark plan could not keep its style minimum development at the RoR floor (Studio explains it). */
  devShortened: boolean;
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
