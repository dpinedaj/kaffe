import { extractBlocks } from "../../../shared/lib/ai/skills/blocks";
import { BREW_METHODS, GRINDS, type Grind } from "../brewCatalogue";
import { retargetDetail } from "../scale/detailGrams";
import { rescaleSteps } from "../scale/doseRescale";
import { clampDose, clampRatio } from "../brewRecommend";
import type { UserBrewRecipe } from "../brewRecipes";
import { tempRange, timeRange } from "./recipeProposal";

/** Fields a check can change on the next brew; anything else is shown as advice only. */
export const CHECK_FIELDS = ["grind", "doseG", "ratio", "tempC", "timeS"] as const;
export type CheckField = (typeof CHECK_FIELDS)[number];

export interface BrewCheck {
  diagnosis: string;
  why: string;
  /** The change as written (shown on the card). */
  field: string;
  from?: string | number;
  to: string | number;
  /** The field is one Kaffe can apply and `to` has the right type. */
  applicable: boolean;
}

const MAX_CHECKS = 3;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseBrewChecks(raw: string): BrewCheck[] {
  const out: BrewCheck[] = [];
  for (const b of extractBlocks(raw, "kaffe-check")) {
    const change = b.change as { field?: unknown; from?: unknown; to?: unknown } | undefined;
    const diagnosis = text(b.diagnosis, 300);
    if (!diagnosis || !change || typeof change !== "object") continue;
    const to = change.to;
    if (!(typeof to === "string" || (typeof to === "number" && Number.isFinite(to)))) continue;
    const field = text(change.field, 30);
    if (!field) continue;
    const from = typeof change.from === "string" || (typeof change.from === "number" && Number.isFinite(change.from)) ? change.from : undefined;
    const known = (CHECK_FIELDS as readonly string[]).includes(field);
    const applicable = known && (field === "grind" ? (GRINDS as unknown[]).includes(to) : typeof to === "number");
    out.push({ diagnosis, why: text(b.why, 400), field, from, to: typeof to === "string" ? to.slice(0, 40) : to, applicable });
    if (out.length >= MAX_CHECKS) break;
  }
  return out;
}

/** The recipe with the one change applied and clamped to the same limits the rest of Kaffe uses. Null when it cannot be applied. */
export function applyBrewCheck(recipe: UserBrewRecipe, check: BrewCheck): UserBrewRecipe | null {
  if (!check.applicable) return null;
  const to = check.to;
  const next = { ...recipe, updatedAt: new Date().toISOString() };
  const clamp = (n: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, n));
  switch (check.field as CheckField) {
    case "grind":
      next.grind = to as Grind;
      break;
    case "doseG":
      next.coffeeG = clampDose(to as number);
      break;
    case "ratio":
      next.ratioN = clampRatio(to as number, recipe.method);
      break;
    case "tempC":
      next.wantedC = clamp(Math.round((to as number) * 10) / 10, tempRange(recipe.method));
      break;
    case "timeS":
      next.timeS = clamp(Math.round(to as number), timeRange(recipe.method));
      break;
  }
  // A dose or ratio change changes the total water: every pour target (and the grams written in the step text) follows
  // it, the same rescale the scale uses for a weighed dose, so the steps never say "pour to 250 g" on a 288 g brew.
  const before = recipe.coffeeG * recipe.ratioN;
  const after = next.coffeeG * next.ratioN;
  if (before > 0 && after > 0 && after !== before && recipe.steps.length) {
    const family = BREW_METHODS.find((m) => m.id === recipe.method)?.family ?? "pour";
    const scaled = rescaleSteps(recipe.steps, after / before, family);
    next.steps = scaled.map((st, i) => ({ ...st, detail: retargetDetail(st.detail, recipe.steps, scaled, i) }));
    // The bypass is part of the cup ratio: it follows too, so the brewer still gets dose × ratio − bypass in proportion.
    if (recipe.bypassG) next.bypassG = Math.round(recipe.bypassG * (after / before));
  }
  return next;
}
