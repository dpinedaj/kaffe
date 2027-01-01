import type { BrewMethod } from "../../shared/lib/brewMethod";
import type { BrewStep, BrewTechnique, Grind } from "./brewCatalogue";
import type { GrindBandId, Grinder, SettingKind } from "./grinders";

/**
 * Community data packs: JSON files under community/recipes/ and community/grinders/, merged by pull
 * request and bundled at build time (see community/README.md). This module holds the file schemas,
 * the validators (run by `npm test` and again at load) and the conversion into catalogue entries.
 * Runtime imports are limited to types so brewCatalogue.ts and grinders.ts can import it.
 */

export const RECIPE_PACK = "kaffe.community-recipe";
export const GRINDER_PACK = "kaffe.community-grinder";
export const PACK_VERSION = 1;

/** A recipe file. Numbers are for one brew; steps are written for those numbers. */
export interface CommunityRecipe {
  pack: typeof RECIPE_PACK;
  version: typeof PACK_VERSION;
  /** Lowercase letters, digits and hyphens; unique within its method and not a built-in id. */
  id: string;
  method: BrewMethod;
  name: string;
  /** GitHub username of the person who added it. */
  contributor: string;
  /** https link to where the recipe and its numbers come from (a competition page, video, article). */
  source: string;
  /** Short credit line shown on the card, e.g. "WBrC 2024 · Jane Doe". */
  credit?: string;
  flavor: string;
  mechanic: string;
  blurb: string;
  doseG: number;
  /** Grams of water per gram of coffee. */
  brewRatio: number;
  /** Grams of bypass water per gram of coffee (AeroPress, iced). */
  bypassRatio?: number;
  wantedC: number;
  timeS: number;
  grind: Grind;
  steps: BrewStep[];
}

/** A grinder file: a built-in Grinder plus who added it. `source` must be the chart or manual the bands come from. */
export interface CommunityGrinder extends Grinder {
  pack: typeof GRINDER_PACK;
  version: typeof PACK_VERSION;
  contributor: string;
}

const METHODS: Record<BrewMethod, true> = {
  v60: true, kalita: true, origami: true, chemex: true, switch: true, clever: true, aeropress: true,
  frenchpress: true, orea: true, coldbrew: true, moka: true, espresso: true, cupping: true, siphon: true, batch: true, phin: true,
};
const GRINDS: Record<Grind, true> = { coarse: true, "medium-coarse": true, medium: true, "medium-fine": true, fine: true };
const BANDS: Record<GrindBandId, true> = {
  espresso: true, moka: true, aeropress: true, v60: true, pourOver: true, steep: true, frenchPress: true, coldBrew: true, cupping: true,
};
const KINDS: Record<SettingKind, true> = { clicks: true, dial: true, niche: true, dotted: true, letters: true, rotation: true, ticks: true, label: true };
const STEP_KINDS = ["pour", "bloom", "wait", "swirl", "stir", "press", "flip", "open", "close", "remove", "serve"];

export const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const USER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const MAX_TEXT = 600;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const has = <T extends string>(table: Record<T, true>, v: unknown): v is T => typeof v === "string" && Object.hasOwn(table, v);

export function isHttpsUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 500) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

function text(o: Obj, key: string, errors: string[], opts: { optional?: boolean; max?: number } = {}): void {
  const v = o[key];
  if (v === undefined && opts.optional) return;
  if (typeof v !== "string" || !v.trim()) errors.push(`${key}: required text`);
  else if (v.length > (opts.max ?? MAX_TEXT)) errors.push(`${key}: longer than ${opts.max ?? MAX_TEXT} characters`);
}

function num(o: Obj, key: string, lo: number, hi: number, errors: string[], optional = false): void {
  const v = o[key];
  if (v === undefined && optional) return;
  if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) errors.push(`${key}: number from ${lo} to ${hi}`);
}

function common(o: Obj, pack: string, errors: string[]): void {
  if (o.pack !== pack) errors.push(`pack: must be "${pack}"`);
  if (o.version !== PACK_VERSION) errors.push(`version: must be ${PACK_VERSION}`);
  if (typeof o.id !== "string" || !ID_RE.test(o.id) || o.id.length > 60) errors.push("id: lowercase letters, digits and hyphens");
  if (typeof o.contributor !== "string" || !USER_RE.test(o.contributor)) errors.push("contributor: your GitHub username");
  if (!isHttpsUrl(o.source)) errors.push("source: an https:// link is required");
}

function noExtra(o: Obj, allowed: string[], errors: string[]): void {
  for (const key of Object.keys(o)) if (!allowed.includes(key)) errors.push(`${key}: unknown field`);
}

/** Problems with a parsed recipe file, or an empty list when it is valid. */
export function validateCommunityRecipe(raw: unknown): string[] {
  if (!isObj(raw)) return ["file must be a JSON object"];
  const errors: string[] = [];
  common(raw, RECIPE_PACK, errors);
  if (!has(METHODS, raw.method)) errors.push(`method: one of ${Object.keys(METHODS).join(", ")}`);
  text(raw, "name", errors, { max: 80 });
  text(raw, "credit", errors, { optional: true, max: 120 });
  text(raw, "flavor", errors, { max: 80 });
  text(raw, "mechanic", errors, { max: 160 });
  text(raw, "blurb", errors);
  num(raw, "doseG", 1, 500, errors);
  num(raw, "brewRatio", 1, 40, errors);
  num(raw, "bypassRatio", 0, 40, errors, true);
  num(raw, "wantedC", 0, 100, errors);
  num(raw, "timeS", 5, 172_800, errors);
  if (!has(GRINDS, raw.grind)) errors.push(`grind: one of ${Object.keys(GRINDS).join(", ")}`);
  const steps = raw.steps;
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > 40) errors.push("steps: 1 to 40 steps");
  else {
    steps.forEach((s, i) => {
      if (!isObj(s) || typeof s.at !== "string" || typeof s.title !== "string" || typeof s.detail !== "string") {
        errors.push(`steps[${i}]: needs at, title and detail text`);
      } else if (s.kind !== undefined && !STEP_KINDS.includes(String(s.kind))) {
        errors.push(`steps[${i}].kind: one of ${STEP_KINDS.join(", ")}`);
      }
    });
  }
  if (Array.isArray(steps) && steps.length > 0 && isObj(steps[0]) && isObj(steps[steps.length - 1])) {
    // The Brew screen writes the grinder setting into the "Prep" card and the timer ends on a serve / remove action.
    if (steps[0].at !== "Prep") errors.push('steps[0].at: the first step is the "Prep" card (grinder setting goes there)');
    const last = steps[steps.length - 1];
    if (last.kind !== "serve" && last.kind !== "remove") errors.push('last step: kind must be "serve" or "remove"');
  }
  noExtra(raw, ["pack", "version", "id", "method", "name", "contributor", "source", "credit", "flavor", "mechanic", "blurb", "doseG", "brewRatio", "bypassRatio", "wantedC", "timeS", "grind", "steps"], errors);
  return errors;
}

/** Problems with a parsed grinder file, or an empty list when it is valid. */
export function validateCommunityGrinder(raw: unknown): string[] {
  if (!isObj(raw)) return ["file must be a JSON object"];
  const errors: string[] = [];
  common(raw, GRINDER_PACK, errors);
  text(raw, "brand", errors, { max: 60 });
  text(raw, "name", errors, { max: 80 });
  text(raw, "unit", errors, { max: 120 });
  text(raw, "note", errors, { optional: true });
  if (!has(KINDS, raw.kind)) errors.push(`kind: one of ${Object.keys(KINDS).join(", ")}`);
  num(raw, "minSafe", 0, 10_000, errors, true);
  num(raw, "steps", 1, 1000, errors, true);
  if (raw.sep !== undefined && raw.sep !== "+" && raw.sep !== "/") errors.push('sep: "+" or "/"');
  if (raw.aliases !== undefined && (!Array.isArray(raw.aliases) || raw.aliases.some((a) => typeof a !== "string"))) {
    errors.push("aliases: list of text");
  }
  if (!isObj(raw.bands) || Object.keys(raw.bands).length === 0) errors.push("bands: at least one band");
  else {
    for (const [id, b] of Object.entries(raw.bands)) {
      if (!has(BANDS, id)) errors.push(`bands.${id}: unknown band (${Object.keys(BANDS).join(", ")})`);
      else if (!isObj(b) || typeof b.lo !== "number" || typeof b.hi !== "number" || !(b.lo >= 0) || !(b.hi > b.lo)) {
        errors.push(`bands.${id}: needs numbers lo >= 0 and hi > lo`);
      }
    }
  }
  noExtra(raw, ["pack", "version", "id", "brand", "name", "kind", "unit", "note", "source", "contributor", "minSafe", "steps", "sep", "aliases", "bands"], errors);
  return errors;
}

/** Recipe file as a catalogue technique. Steps are the contributor's; the app does not rebuild them. */
export function recipeToTechnique(r: CommunityRecipe): BrewTechnique {
  return {
    id: r.id,
    name: r.name,
    mechanic: r.mechanic,
    flavor: r.flavor,
    blurb: r.blurb,
    timeS: r.timeS,
    wantedC: r.wantedC,
    doseG: r.doseG,
    brewRatio: r.brewRatio,
    bypassRatio: r.bypassRatio,
    grind: r.grind,
    origin: r.credit ?? `Community · @${r.contributor}`,
    community: true,
    contributor: r.contributor,
    sourceUrl: r.source,
    steps: r.steps,
  };
}

const recipeFiles = import.meta.glob<unknown>("/community/recipes/*.json", { eager: true, import: "default" });
const grinderFiles = import.meta.glob<unknown>("/community/grinders/*.json", { eager: true, import: "default" });

/** Every pack file as [path, parsed JSON]. Tests validate all of them; the app only loads the valid ones. */
export const RECIPE_FILES: [string, unknown][] = Object.entries(recipeFiles);
export const GRINDER_FILES: [string, unknown][] = Object.entries(grinderFiles);

export const COMMUNITY_RECIPES: CommunityRecipe[] = RECIPE_FILES
  .filter(([, raw]) => validateCommunityRecipe(raw).length === 0)
  .map(([, raw]) => raw as CommunityRecipe);

export const COMMUNITY_GRINDERS: CommunityGrinder[] = GRINDER_FILES
  .filter(([, raw]) => validateCommunityGrinder(raw).length === 0)
  .map(([, raw]) => raw as CommunityGrinder);

export function communityTechniques(method: BrewMethod): BrewTechnique[] {
  return COMMUNITY_RECIPES.filter((r) => r.method === method).map(recipeToTechnique);
}
