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

function step(grind: Grind, dir: 1 | -1): Grind {
  const i = Math.max(0, Math.min(GRINDS.length - 1, GRINDS.indexOf(grind) + dir));
  return GRINDS[i];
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
  const shot = recipe.method === "espresso";
  if (balance === "sour") {
    tips.push({ key: "taste.tip.finer", vars: grindStepVars(step(recipe.grind, 1), recipe.setting, 1) });
  }
  if (balance === "bitter") {
    tips.push({ key: "taste.tip.coarser", vars: grindStepVars(step(recipe.grind, -1), recipe.setting, -1) });
  }
  const r = recipe.ratioN;
  const fmt = (n: number) => `1:${Math.round(n * 10) / 10}`;
  if (strength === "weak") tips.push({ key: "taste.tip.stronger", vars: { ratio: fmt(shot ? r * 0.9 : r * 0.93) } });
  if (strength === "strong") tips.push({ key: "taste.tip.weaker", vars: { ratio: fmt(shot ? r * 1.1 : r * 1.07) } });
  if (!tips.length) tips.push({ key: "taste.tip.keep" });
  return tips;
}
