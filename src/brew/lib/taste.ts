import type { BrewMethod, Grind } from "./brewCatalogue";
import type { TasteBalance, TasteStrength } from "../../shared/lib/tasteLog";
import { grindStepVars, type GrindSetting } from "./grinders";

export const BALANCES: TasteBalance[] = ["sour", "balanced", "bitter"];
export const STRENGTHS: TasteStrength[] = ["weak", "right", "strong"];

export interface TasteTip {
  key: "taste.tip.finer" | "taste.tip.coarser" | "taste.tip.stronger" | "taste.tip.weaker" | "taste.tip.keep";
  vars?: Record<string, string | number>;
}

const GRINDS: Grind[] = ["coarse", "medium-coarse", "medium", "medium-fine", "fine"];

export function stepGrind(grind: Grind, dir: 1 | -1): Grind {
  const i = Math.max(0, Math.min(GRINDS.length - 1, GRINDS.indexOf(grind) + dir));
  return GRINDS[i];
}

/** Ratio (water per gram) multiplier for a weak / strong cup; espresso moves further. Kaffe heuristic. */
export function ratioFactor(strength: TasteStrength, method: BrewMethod): number {
  const shot = method === "espresso";
  if (strength === "weak") return shot ? 0.9 : 0.93;
  if (strength === "strong") return shot ? 1.1 : 1.07;
  return 1;
}

/**
 * Next-cup moves: extraction first (grind / time / temperature), then strength (ratio).
 * With the kitchen grinder's `setting`, a grind move also names the setting to go to.
 */
export function tasteTips(
  balance: TasteBalance,
  strength: TasteStrength,
  recipe: { grind: Grind; ratioN: number; method: BrewMethod; setting?: GrindSetting },
): TasteTip[] {
  const tips: TasteTip[] = [];
  if (balance === "sour") {
    tips.push({ key: "taste.tip.finer", vars: grindStepVars(stepGrind(recipe.grind, 1), recipe.setting, 1) });
  }
  if (balance === "bitter") {
    tips.push({ key: "taste.tip.coarser", vars: grindStepVars(stepGrind(recipe.grind, -1), recipe.setting, -1) });
  }
  const r = recipe.ratioN;
  const fmt = (n: number) => `1:${Math.round(n * 10) / 10}`;
  if (strength === "weak") tips.push({ key: "taste.tip.stronger", vars: { ratio: fmt(r * ratioFactor(strength, recipe.method)) } });
  if (strength === "strong") tips.push({ key: "taste.tip.weaker", vars: { ratio: fmt(r * ratioFactor(strength, recipe.method)) } });
  if (!tips.length) tips.push({ key: "taste.tip.keep" });
  return tips;
}
