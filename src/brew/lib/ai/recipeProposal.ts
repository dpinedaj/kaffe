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
const MAX_STEPS = 14;
const MAX_RECIPES = 3;
/** Step kinds and motions a coach card may use (the timer's own; anything else is dropped). */
const COACH_KINDS = ["bloom", "pour", "swirl", "stir", "wait", "press", "flip", "serve"] as const;
type CoachKind = (typeof COACH_KINDS)[number];
const COACH_MOTIONS = ["swirl", "stir-ns-ew", "spiral", "center", "press", "flip", "stir-round", "break", "skim", "open", "close", "remove", "decant"] as const;
type CoachMotion = (typeof COACH_MOTIONS)[number];

/** One step of a coach card: when, what kind, the scale target for pours, and a barista-style description. */
export interface CoachStep {
  atS: number;
  kind: CoachKind;
  /** Cumulative scale grams at the end of a pour or bloom. */
  toG?: number;
  /** When the pour should be finished (seconds). */
  endS?: number;
  title?: string;
  detail?: string;
  motion?: CoachMotion;
}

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
  /** The brew, step by step (from `steps`, or the older `pours` list). */
  steps: CoachStep[];
  /** What the recipe is and why it suits this coffee; for an adapted recipe, what changed and why. */
  about: string;
  /** Who or what it is adapted from ("Adapted from …, World Brewers Cup 2025"). */
  credit: string;
  /** Before brewing: rinse, preheat, grind setting, bed prep. */
  prep: string;
  /** Water recipe or minerals, when the recipe calls for one. */
  water: string;
  /** Short tips to taste and adjust, at most four. */
  tips: string[];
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

/** Spanish names a reply may use for a method (squashed: lower case, no accents or spaces). */
const METHOD_ALIASES: Partial<Record<BrewMethod, string[]>> = {
  frenchpress: ["prensafrancesa", "prensa"],
  siphon: ["sifon"],
  coldbrew: ["infusionenfrio"],
  espresso: ["expreso"],
  cupping: ["cata"],
};

const squash = (v: string) => v.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/**
 * The Kaffe method id a model meant: the id itself, any casing or spacing of the id or display name ("AeroPress",
 * "Hario V60", "french-press"), or one with extra words ("Aeropress invertida"). Longest match wins (so "OREA V3" is not V60).
 */
export function methodId(v: unknown): BrewMethod | null {
  if (typeof v !== "string") return null;
  const key = squash(v);
  if (!key) return null;
  const exact = BREW_METHODS.find((m) => m.id === key || squash(m.name) === key);
  if (exact) return exact.id;
  let best: BrewMethod | null = null;
  let len = 0;
  for (const m of BREW_METHODS) {
    for (const name of [m.id, squash(m.name), ...(METHOD_ALIASES[m.id] ?? [])]) {
      if (name.length >= 3 && key.includes(name) && name.length > len) [best, len] = [m.id, name.length];
    }
  }
  return best;
}

/** A ratio as a number, or written "1:16" / "16" / "1:16.5" (models in either language do). */
function ratioNumber(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const m = v.replace(",", ".").match(/^\s*(?:1\s*[:/]\s*)?(\d+(?:\.\d+)?)\s*$/);
  return m ? Number(m[1]) : v;
}

/** Brewers with a valve (Switch, Clever), the one you flip (AeroPress) and those with a plunger or press. */
const VALVE_METHODS: readonly BrewMethod[] = ["switch", "clever"];
const FLIP_METHODS: readonly BrewMethod[] = ["aeropress"];
const PRESS_METHODS: readonly BrewMethod[] = ["aeropress", "frenchpress", "phin"];

/**
 * Gives any coach step list the shape of Kaffe's own cards, however unusual the recipe (sorted in place):
 * - kinds and motions fit the brewer: no valve on an AeroPress, no flip or press on a dripper (they become a plain wait);
 * - one ending: only a serve step that is the last step stays a serve, earlier ones become waits;
 * - the brew time agrees with the steps: it ends at the final serve, and never before the last step or pour finishes.
 * Returns the brew time to use (undefined when there were neither steps nor a time).
 */
export function shapeSteps(steps: CoachStep[], method: BrewMethod, timeS: number | undefined, [lo, hi]: [number, number]): number | undefined {
  const fits = (m: string) =>
    m === "open" || m === "close" ? VALVE_METHODS.includes(method) : m === "flip" ? FLIP_METHODS.includes(method) : m === "press" ? PRESS_METHODS.includes(method) : true;
  for (const s of steps) {
    if (!fits(s.kind)) s.kind = "wait";
    if (s.motion && !fits(s.motion)) delete s.motion;
  }
  steps.forEach((s, i) => {
    if (s.kind === "serve" && i < steps.length - 1) {
      s.kind = "wait";
      if (s.motion === "decant") delete s.motion;
    }
  });
  if (!steps.length) return timeS;
  const last = steps[steps.length - 1];
  const before = last.kind === "serve" ? steps.slice(0, -1) : steps;
  const busyUntil = Math.max(0, ...before.map((s) => s.endS ?? s.atS));
  let end: number;
  if (last.kind === "serve") {
    // The serve is the end of the brew: it cannot come before the previous step finished.
    last.atS = Math.max(last.atS, busyUntil);
    delete last.endS;
    end = last.atS;
  } else end = Math.max(timeS ?? 0, busyUntil);
  return clamp(end, lo, hi);
}

/** The typed fields of a `kaffe-recipe` block, unknown fields dropped, numbers clamped. Null when the method is not a Kaffe method. */
export function sanitizeRecipe(raw: Record<string, unknown>, requireSources: boolean): RecipeProposal | null {
  const method = methodId(raw.method);
  if (!method) return null;
  // Only valid http(s) sources are kept. Research (requireSources) needs at least one; any other card just loses the
  // entries without a link (a model citing "Tetsu Kasuya" without a URL should not cost the user the recipe).
  const sources = sanitizeSources(raw.sources);
  if (requireSources && sources.length === 0) return null;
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
  let ratio = take("ratio", ratioNumber(raw.ratio), base.ratio, (n) => clampRatio(n, method));
  // The steps are the brew: when the last scale target and dose × ratio disagree by more than 5%, the ratio follows the
  // steps (and is listed as adjusted, so the card says so) rather than a card that says 251 g while the pours end at 210 g.
  const listedSteps: unknown[] = Array.isArray(raw.steps) ? raw.steps : Array.isArray(raw.pours) ? raw.pours : [];
  const lastTarget = Math.max(0, ...listedSteps.map((x) => num((x as { toG?: unknown } | null)?.toG) ?? 0));
  const implied = Math.round((lastTarget / doseG) * 10) / 10;
  const [rLo, rHi] = methodWindow(method).ratio;
  // Only a believable brew ratio wins: a lone partial pour (45 g) or a runaway target (9999 g) is clamped, not followed.
  if (implied >= rLo && implied <= rHi && Math.abs(lastTarget - doseG * ratio) / (doseG * ratio) > 0.05) {
    ratio = implied;
    if (!adjusted.includes("ratio")) adjusted.push("ratio");
  }
  const tempC = take("tempC", raw.tempC, base.wantedC, (n) => clamp(Math.round(n * 10) / 10, tLo, tHi));
  let grind: Grind = base.grind;
  if ((GRINDS as unknown[]).includes(raw.grind)) grind = raw.grind as Grind;
  else adjusted.push("grind");
  const timeN = num(raw.timeS);
  let timeS = timeN === undefined ? undefined : clamp(Math.round(timeN), sLo, sHi);
  if (timeN !== undefined && timeS !== timeN) adjusted.push("timeS");

  const words = (v: unknown, max: number) => (typeof v === "string" ? capWords(v, max) : "");
  const maxG = Math.round(doseG * ratio * 1.05);
  // `steps` (kind, target, timing, description) is the full card; the older `pours` list still reads as pour steps.
  const rawSteps: unknown[] = Array.isArray(raw.steps) ? raw.steps : Array.isArray(raw.pours) ? raw.pours : [];
  const steps: CoachStep[] = [];
  for (const item of rawSteps.slice(0, MAX_STEPS)) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const atS = num(s.atS);
    if (atS === undefined || atS < 0) continue;
    const toG = num(s.toG);
    const kind: CoachKind = (COACH_KINDS as readonly unknown[]).includes(s.kind) ? (s.kind as CoachKind) : toG !== undefined ? "pour" : "wait";
    const step: CoachStep = { atS: Math.round(clamp(atS, 0, sHi)), kind };
    if (toG !== undefined && toG > 0 && (kind === "pour" || kind === "bloom")) step.toG = Math.round(clamp(toG, 1, maxG));
    const endS = num(s.endS);
    if (endS !== undefined && endS > step.atS) step.endS = Math.round(clamp(endS, step.atS, sHi));
    const title = words(s.title, 60);
    if (title) step.title = title;
    const detail = words(s.detail ?? s.note, 420);
    if (detail) step.detail = detail;
    if ((COACH_MOTIONS as readonly unknown[]).includes(s.motion)) step.motion = s.motion as CoachMotion;
    steps.push(step);
  }
  steps.sort((a, b) => a.atS - b.atS);
  // Scale targets only go up: a pour that would read lower than an earlier one keeps its text but loses the target.
  let high = 0;
  for (const s of steps) {
    if (s.toG === undefined) continue;
    if (s.toG <= high) delete s.toG;
    else high = s.toG;
  }
  timeS = shapeSteps(steps, method, timeS, [sLo, sHi]);
  const tips = (Array.isArray(raw.tips) ? raw.tips : []).map((x) => words(x, 200)).filter(Boolean).slice(0, 4);
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const flavour = Array.isArray(raw.flavour) ? raw.flavour.filter((x) => typeof x === "string").join(", ").slice(0, 120) : text(raw.flavour, 120);
  return {
    name: words(raw.name, 40),
    method,
    doseG,
    ratio,
    tempC,
    grind,
    flavour,
    flavours: flavourIds(flavour),
    timeS,
    steps,
    about: words(raw.about, 600),
    credit: words(raw.credit, 120),
    prep: words(raw.prep, 500),
    water: words(raw.water, 240),
    tips,
    sources,
    adjusted,
  };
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

/**
 * Why the `kaffe-recipe` blocks in a reply were not accepted, in English for the reformat request. Empty when every
 * block is fine.
 */
export function recipeIssues(text: string, opts: { requireSources?: boolean } = {}): string[] {
  const out: string[] = [];
  for (const raw of extractBlocks(text, "kaffe-recipe")) {
    if (!methodId(raw.method)) out.push(`"method" must be one of: ${BREW_METHOD_IDS.join(", ")} (got ${JSON.stringify(raw.method ?? null)}).`);
    else if (opts.requireSources && sanitizeSources(raw.sources).length === 0) {
      out.push('This answer used web research: "sources" must list at least one { "title", "url" } with a full http(s) link.');
    }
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
  // Every step says what to do: the model's description, else a plain default. Pour targets (toG / fromG), timing and
  // the step kind are kept so the scale, the voice and the timer treat it like any other recipe.
  const pours = p.steps.filter((s) => s.toG !== undefined);
  const nextAfter = (atS: number) => p.steps.find((s) => s.atS > atS);
  let fromG = 0;
  const body: BrewStep[] = p.steps.map((st) => {
    const next = nextAfter(st.atS);
    const nextAt = next ? formatBrewTime(next.atS) : end;
    let title = st.title ?? "";
    let detail = st.detail ?? "";
    const out: Partial<BrewStep> = {};
    if (st.toG !== undefined) {
      const bloom = st.kind === "bloom" || (pours[0] === st && pours.length > 1 && st.toG <= p.doseG * 3.5);
      const last = pours[pours.length - 1] === st;
      title ||= translate(locale, bloom ? "coach.recipe.bloomStep" : "coach.recipe.pourStep", { g: st.toG });
      detail ||= bloom
        ? translate(locale, "coach.recipe.bloomDetail", { g: st.toG, next: nextAt })
        : last
          ? translate(locale, "coach.recipe.lastDetail", { d: st.toG - fromG, g: st.toG, end })
          : translate(locale, "coach.recipe.pourDetail", { d: st.toG - fromG, g: st.toG, next: nextAt });
      Object.assign(out, { kind: bloom ? "bloom" : "pour", toG: st.toG, ...(fromG > 0 ? { fromG } : {}) });
      fromG = st.toG;
    } else {
      title ||= translate(locale, `coach.recipe.kind.${st.kind}` as MessageKey);
      detail ||= translate(locale, "coach.recipe.waitDetail", { next: nextAt });
      out.kind = st.kind === "bloom" || st.kind === "pour" ? "wait" : st.kind;
    }
    return {
      at: formatBrewTime(st.atS),
      title,
      detail,
      ...out,
      ...(st.endS !== undefined ? { pourEndS: st.endS } : {}),
      ...(st.motion ? { motion: st.motion } : {}),
    } as BrewStep;
  });
  if (!body.length) {
    body.push({ at: "0:00", title: translate(locale, "coach.recipe.allStep", { g: waterG }), detail: translate(locale, "coach.recipe.allDetail", { g: waterG, end }), toG: waterG });
  }
  // Prep (rinse, preheat, grind, water recipe) first, tips to taste and adjust last: the same shape as Kaffe's own cards.
  const prepText = [p.prep, p.water && translate(locale, "coach.recipe.waterLine", { water: p.water.replace(/[.\s]+$/, "") })].filter(Boolean).join(" ");
  // One ending: when the brew already ends with a serve step, the tips go behind its (i); otherwise they are the ending.
  const finalServe = body[body.length - 1]?.kind === "serve" ? body[body.length - 1] : null;
  if (finalServe && p.tips.length) {
    finalServe.note = [finalServe.note, `${translate(locale, "coach.recipe.tipsTitle")}: ${p.tips.join(" ")}`].filter(Boolean).join("\n\n");
  }
  const steps: BrewStep[] = [
    ...(prepText ? [{ at: translate(locale, "coach.recipe.prepAt"), title: translate(locale, "coach.recipe.prepTitle"), detail: prepText }] : []),
    ...body,
    ...(p.tips.length && !finalServe ? [{ at: end, title: translate(locale, "coach.recipe.tipsTitle"), detail: p.tips.join(" "), kind: "serve" as const }] : []),
  ];
  return {
    ...base,
    flavor: p.flavours.length ? p.flavours.map((id) => translate(locale, `flavor.${id}` as MessageKey)).join(", ") : p.flavour,
    mechanic: p.about,
    origin: p.credit ? `${p.credit} · ${youOrigin()}` : youOrigin(),
    coffeeG: p.doseG,
    ratioN: p.ratio,
    wantedC: p.tempC,
    timeS: p.timeS ?? BASE[p.method].medium.timeS,
    grind: p.grind,
    steps,
  };
}
