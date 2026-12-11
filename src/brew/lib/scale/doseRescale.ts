import type { BrewMethodInfo, BrewStep } from "../brewCatalogue";

/** Kaffe heuristic: a weighed dose more than 10% off the recipe is flagged (grind and timing were set for the recipe dose). */
export const DOSE_WARN_FRACTION = 0.1;
/** A weighed dose below this is a stray reading (an empty or half-loaded scale), not a dose. */
export const MIN_DOSE_G = 1;

/** Kaffe heuristic: a weighed dose under half or over double the recipe's is a wrong reading or the wrong recipe, not a rescale. */
export const RESCALE_MIN_FACTOR = 0.5;
export const RESCALE_MAX_FACTOR = 2;

/** True when weighing `weighedG` against `recipeDoseG` is a factor Kaffe will rescale the pours by. */
export function rescaleInRange(recipeDoseG: number, weighedG: number): boolean {
  if (!(recipeDoseG > 0) || !Number.isFinite(weighedG)) return false;
  const f = weighedG / recipeDoseG;
  return f >= RESCALE_MIN_FACTOR && f <= RESCALE_MAX_FACTOR;
}

type Family = BrewMethodInfo["family"];

/** Pressure brews (espresso) are tuned to a tenth of a gram; everything else to whole grams. */
function roundG(g: number, family: Family): number {
  return family === "pressure" ? Math.round(g * 10) / 10 : Math.round(g);
}

export interface DoseRescale {
  recipeDoseG: number;
  /** The weighed dose, to 0.1 g. */
  doseG: number;
  /** weighed dose / recipe dose: every pour target is multiplied by this, so the ratio is kept. */
  factor: number;
  recipeWaterG: number;
  waterG: number;
  /** Water per gram of coffee, to 0.1 (the same before and after). */
  ratio: number;
  /** |weighed − recipe| / recipe. */
  differsBy: number;
  /** More than DOSE_WARN_FRACTION off the recipe. */
  warn: boolean;
}

/** Numbers for "15 g → 16.2 g · pours rescaled, 1:16.7 kept". Null when there is nothing sensible to rescale. */
export function doseRescale(recipeDoseG: number, recipeWaterG: number, weighedG: number, family: Family): DoseRescale | null {
  if (!(recipeDoseG > 0) || !(recipeWaterG > 0) || !Number.isFinite(weighedG) || weighedG < MIN_DOSE_G) return null;
  if (!rescaleInRange(recipeDoseG, weighedG)) return null;
  const doseG = Math.round(weighedG * 10) / 10;
  const factor = doseG / recipeDoseG;
  const differsBy = Math.round(Math.abs(factor - 1) * 1e6) / 1e6;
  return {
    recipeDoseG,
    doseG,
    factor,
    recipeWaterG,
    waterG: roundG(recipeWaterG * factor, family),
    ratio: Math.round((recipeWaterG / recipeDoseG) * 10) / 10,
    differsBy,
    warn: differsBy > DOSE_WARN_FRACTION,
  };
}

/** Every pour / bloom target multiplied by `factor` (times and text stay as they are). Rounding is monotonic, so each pour still starts where the last one ended. */
export function rescaleSteps(steps: BrewStep[], factor: number, family: Family): BrewStep[] {
  if (factor === 1 || !(factor > 0)) return steps;
  return steps.map((s) =>
    s.toG == null ? s : { ...s, toG: roundG(s.toG * factor, family), ...(s.fromG != null ? { fromG: roundG(s.fromG * factor, family) } : {}) },
  );
}
