import { expandCurve, rebuildFromAnchors, timeAtValue } from "../curve";
import { type BrewId, type FlavorId, type ProcessId, type VarietyInfo } from "../../../shared/lib/knowledge";
import { type Point } from "../../../shared/lib/kpro";
import { type FlavorPick } from "../../../shared/lib/roastTypes";
import { type RoastIntent } from "../../../shared/lib/roastIntent";
import { Adjustment } from "./types";

const ZERO: Adjustment = {
  fcTemp: 0,
  preheatW: 0,
  dryingS: 0,
  midS: 0,
  developmentS: 0,
  fanRpm: 0,
};

export function add(a: Adjustment, b: Adjustment): Adjustment {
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

export function originAdjustment(process: ProcessId, brew: BrewId): Adjustment {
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

export const VOLATILE_FLAVORS: FlavorId[] = ["floral", "fruity", "bright", "juicy"];
export const HEAVY_FLAVORS: FlavorId[] = ["body", "deepSweet"];

export function flavorMass(intent: RoastIntent, ids: FlavorId[]): number {
  return intent.flavors.filter((f) => ids.includes(f.id)).reduce((s, f) => s + f.weight, 0);
}

/** Two flavor picks share one budget. A single pick keeps its own 0–1 weight. */
export function shareFlavorBudget(picks: FlavorPick[]): FlavorPick[] {
  if (picks.length <= 1) return picks.map((p) => ({ ...p, weight: Math.max(0, Math.min(1, p.weight)) }));
  const live = picks.map((p) => ({ ...p, weight: Math.max(0, p.weight) }));
  const sum = live.reduce((s, p) => s + p.weight, 0);
  if (sum <= 0) return live.map((p, i) => ({ ...p, weight: i === 0 ? 1 : 0 }));
  return live.map((p) => ({ ...p, weight: p.weight / sum }));
}

export function flavorAdjustment(picks: FlavorPick[]): Adjustment {
  return shareFlavorBudget(picks).reduce(
    (acc, pick) => add(acc, scale(FLAVOR_DELTA[pick.id], pick.weight)),
    { ...ZERO },
  );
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
