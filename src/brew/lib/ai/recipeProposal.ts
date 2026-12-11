import type { MessageKey } from "../../../i18n/en";
import { translate, type Locale } from "../../../i18n/translate";
import { capWords, extractBlocks } from "../../../shared/lib/ai/skills/blocks";
import { sanitizeSources } from "../../../shared/lib/ai/skills/sources";
import type { CoachSource } from "../../../shared/lib/ai/skills/types";
import { FLAVORS, type FlavorId } from "../../../shared/lib/knowledge";
import { BASE, BREW_METHODS, GRINDS, formatBrewTime, type BrewMethod, type BrewStep, type Grind } from "../brewCatalogue";
import { clampDose, clampRatio } from "../brewRecommend";
import { blankRecipe, youOrigin, type UserBrewRecipe } from "../brewRecipes";

export const BREW_METHOD_IDS = BREW_METHODS.map((m) => m.id);
const MAX_POURS = 12;
const MAX_RECIPES = 3;

/** A kaffe-recipe block after whitelisting and clamping. `adjusted` lists the fields that were missing or out of range. */
export interface RecipeProposal {
  name: string;
  method: BrewMethod;
  doseG: number;
  ratio: number;
  tempC: number;
  grind: Grind;
  /** The flavour goal as written. */
  flavour: string;
  /** The goals Kaffe knows (by id or name), at most two; shown with the brew UI's labels. */
  flavours: FlavorId[];
  timeS?: number;
  /** Cumulative scale targets: pour until the scale reads `toG` at `atS` seconds. */
  pours: { atS: number; toG: number; note?: string }[];
  sources: CoachSource[];
  adjusted: string[];
}

export interface Reason {
  key: MessageKey;
  vars?: Record<string, string | number>;
}

export interface Validation {
  status: "ok" | "warn";
  reasons: Reason[];
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Hard limits: water is liquid (cold brew 2-25 C, hot methods 60-100 C), a shot is seconds, a cold steep is hours. */
export function tempRange(method: BrewMethod): [number, number] {
  return method === "coldbrew" ? [2, 25] : [60, 100];
}
export function timeRange(method: BrewMethod): [number, number] {
  if (method === "coldbrew") return [4 * 3600, 24 * 3600];
  if (method === "espresso") return [10, 90];
  return [30, 1800];
}

/** The typed fields of a `kaffe-recipe` block, unknown fields dropped, numbers clamped. Null when the method is not a Kaffe method id. */
export function sanitizeRecipe(raw: Record<string, unknown>, requireSources: boolean): RecipeProposal | null {
  const method = BREW_METHOD_IDS.find((id) => id === raw.method);
  if (!method) return null;
  const sources = sanitizeSources(raw.sources);
  // A block that lists sources must list valid ones; research (requireSources) needs at least one. An empty list means
  // "no sources" (models add `"sources": []` by habit) and is fine outside research.
  const listed = Array.isArray(raw.sources) ? raw.sources.length > 0 : raw.sources != null;
  if ((requireSources || listed) && sources.length === 0) return null;
  const base = BASE[method].medium;
  const adjusted: string[] = [];

  const take = (field: string, value: unknown, fallback: number, fix: (n: number) => number): number => {
    const n = num(value);
    if (n === undefined) {
      adjusted.push(field);
      return fallback;
    }
    const out = fix(n);
    if (out !== n && Math.abs(out - n) > 1e-9) adjusted.push(field);
    return out;
  };
  const [tLo, tHi] = tempRange(method);
  const [sLo, sHi] = timeRange(method);
  const doseG = take("doseG", raw.doseG, base.doseG, clampDose);
  const ratio = take("ratio", raw.ratio, base.ratio, (n) => clampRatio(n, method));
  const tempC = take("tempC", raw.tempC, base.wantedC, (n) => clamp(Math.round(n * 10) / 10, tLo, tHi));
  let grind: Grind = base.grind;
  if ((GRINDS as unknown[]).includes(raw.grind)) grind = raw.grind as Grind;
  else adjusted.push("grind");
  const timeN = num(raw.timeS);
  const timeS = timeN === undefined ? undefined : clamp(Math.round(timeN), sLo, sHi);
  if (timeN !== undefined && timeS !== timeN) adjusted.push("timeS");

  const pours: RecipeProposal["pours"] = [];
  if (Array.isArray(raw.pours)) {
    const maxG = Math.round(doseG * ratio * 1.05);
    for (const p of raw.pours.slice(0, MAX_POURS)) {
      const atS = num((p as { atS?: unknown })?.atS);
      const toG = num((p as { toG?: unknown })?.toG);
      if (atS === undefined || toG === undefined || atS < 0 || toG <= 0) continue;
      const rawNote = (p as { note?: unknown })?.note;
      const note = typeof rawNote === "string" ? capWords(rawNote, 160) : "";
      pours.push({ atS: Math.round(clamp(atS, 0, sHi)), toG: Math.round(clamp(toG, 1, maxG)), ...(note ? { note } : {}) });
    }
    pours.sort((a, b) => a.atS - b.atS);
  }
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const flavour = Array.isArray(raw.flavour) ? raw.flavour.filter((x) => typeof x === "string").join(", ").slice(0, 120) : text(raw.flavour, 120);
  return { name: typeof raw.name === "string" ? capWords(raw.name, 40) : "", method, doseG, ratio, tempC, grind, flavour, flavours: flavourIds(flavour), timeS, pours, sources, adjusted };
}

/** Valid recipes from every `kaffe-recipe` block (version 1 only). Research drops proposals without http(s) sources. */
export function parseRecipeBlocks(text: string, opts: { requireSources?: boolean } = {}): RecipeProposal[] {
  const out: RecipeProposal[] = [];
  for (const raw of extractBlocks(text, "kaffe-recipe")) {
    const p = sanitizeRecipe(raw, opts.requireSources === true);
    if (p) out.push(p);
    if (out.length >= MAX_RECIPES) break;
  }
  return out;
}

/** Flavour goals named by Kaffe id ("lightSweet") or name ("Light Sweet"), at most two. Other words stay free text. */
export function flavourIds(text: string): FlavorId[] {
  const out: FlavorId[] = [];
  for (const token of text.split(/[,;/&]+/)) {
    const key = token.toLowerCase().replace(/[\s_-]+/g, "");
    const f = FLAVORS.find((x) => x.id.toLowerCase() === key || x.name.toLowerCase().replace(/[\s_-]+/g, "") === key);
    if (f && !out.includes(f.id)) out.push(f.id);
  }
  return out.slice(0, 2);
}

const GRIND_INDEX = (g: Grind) => GRINDS.indexOf(g);

/**
 * The window a proposal is compared with: the spread of Kaffe's own starting cards for the method (BASE, light to dark;
 * sources in docs/BREW.md) plus a margin. The margins are a Kaffe heuristic.
 */
export function methodWindow(method: BrewMethod) {
  const rows = Object.values(BASE[method]);
  const range = (f: (r: (typeof rows)[number]) => number) => [Math.min(...rows.map(f)), Math.max(...rows.map(f))] as const;
  const [rLo, rHi] = range((r) => r.ratio);
  const [tLo, tHi] = range((r) => r.wantedC);
  const [dLo, dHi] = range((r) => r.doseG);
  const [gLo, gHi] = range((r) => GRIND_INDEX(r.grind));
  return {
    ratio: [Math.round(rLo * 0.88 * 10) / 10, Math.round(rHi * 1.12 * 10) / 10] as const,
    tempC: [tLo - 5, tHi + 4] as const,
    doseG: [dLo * 0.5, dHi * 2.5] as const,
    grind: [Math.max(0, gLo - 1), Math.min(GRINDS.length - 1, gHi + 1)] as const,
  };
}

/** Green check or warning with reasons (i18n keys). Clamped or missing fields and values outside the method's usual window warn. */
export function validateRecipe(p: RecipeProposal): Validation {
  const reasons: Reason[] = [];
  const w = methodWindow(p.method);
  if (p.adjusted.length) reasons.push({ key: "coach.check.adjusted", vars: { fields: p.adjusted.join(", ") } });
  if (p.ratio < w.ratio[0] || p.ratio > w.ratio[1]) {
    reasons.push({ key: "coach.check.ratio", vars: { v: p.ratio, lo: w.ratio[0], hi: w.ratio[1] } });
  }
  if (p.method !== "coldbrew" && (p.tempC < w.tempC[0] || p.tempC > w.tempC[1])) {
    reasons.push({ key: "coach.check.temp", vars: { v: p.tempC, lo: w.tempC[0], hi: w.tempC[1] } });
  }
  if (p.doseG < w.doseG[0] || p.doseG > w.doseG[1]) {
    reasons.push({ key: "coach.check.dose", vars: { v: p.doseG, lo: Math.round(w.doseG[0]), hi: Math.round(w.doseG[1]) } });
  }
  const gi = GRIND_INDEX(p.grind);
  if (gi < w.grind[0] || gi > w.grind[1]) reasons.push({ key: "coach.check.grind", vars: { v: p.grind } });
  return { status: reasons.length ? "warn" : "ok", reasons };
}

/** The proposal as a My-recipes entry, ready for the same "open this recipe" flow a shared link uses. */
export function recipeToUser(p: RecipeProposal, locale: Locale, name: string): UserBrewRecipe {
  const base = blankRecipe(p.method, p.name || name);
  const waterG = Math.round(p.doseG * p.ratio);
  const endS = p.timeS ?? BASE[p.method].medium.timeS;
  const end = formatBrewTime(endS);
  // Every step says what to do: the model's note for that pour, else a plain default. Pour targets (toG / fromG) and
  // the step kind are kept so the scale, the voice and the timer treat it like any other recipe.
  const steps: BrewStep[] = p.pours.length
    ? p.pours.map((pour, i) => {
        const fromG = i === 0 ? 0 : p.pours[i - 1].toG;
        const next = p.pours[i + 1];
        const last = i === p.pours.length - 1;
        const bloom = i === 0 && p.pours.length > 1 && pour.toG <= p.doseG * 3.5;
        const fallback = bloom
          ? translate(locale, "coach.recipe.bloomDetail", { g: pour.toG, next: formatBrewTime(next.atS) })
          : last
            ? translate(locale, "coach.recipe.lastDetail", { d: pour.toG - fromG, g: pour.toG, end })
            : translate(locale, "coach.recipe.pourDetail", { d: pour.toG - fromG, g: pour.toG, next: formatBrewTime(next.atS) });
        return {
          at: formatBrewTime(pour.atS),
          title: translate(locale, bloom ? "coach.recipe.bloomStep" : "coach.recipe.pourStep", { g: pour.toG }),
          detail: pour.note || fallback,
          kind: bloom ? ("bloom" as const) : ("pour" as const),
          toG: pour.toG,
          ...(fromG > 0 ? { fromG } : {}),
        };
      })
    : [{ at: "0:00", title: translate(locale, "coach.recipe.allStep", { g: waterG }), detail: translate(locale, "coach.recipe.allDetail", { g: waterG, end }), toG: waterG }];
  return {
    ...base,
    flavor: p.flavours.length ? p.flavours.map((id) => translate(locale, `flavor.${id}` as MessageKey)).join(", ") : p.flavour,
    origin: youOrigin(),
    coffeeG: p.doseG,
    ratioN: p.ratio,
    wantedC: p.tempC,
    timeS: p.timeS ?? BASE[p.method].medium.timeS,
    grind: p.grind,
    steps,
  };
}
