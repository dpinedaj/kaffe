import type { MessageKey } from "../../i18n/en";
import { translate, type Locale } from "../../i18n/translate";
import {
  BREW_METHODS,
  boilingPointC,
  formatBrewTime,
  type BrewMethod,
  type BrewRecipe,
  type BrewStep,
  type Grind,
} from "./brewCatalogue";
import { clampDose, clampRatio, fitToBrewer } from "./brewRecommend";
import { fitSavedSteps } from "./brewSteps";
import { hasCapacity } from "./brewerSizes";
import { cardBody } from "./cardCode";

export const USER_RECIPE_KIND = "kaffe.brew-recipe";
export const USER_RECIPE_PACK = "kaffe.brew-recipe-pack";
export const USER_RECIPE_VERSION = 1;

const KEY = "kaffe.brew.mine.v1";
const GRINDS: Grind[] = ["coarse", "medium-coarse", "medium", "medium-fine", "fine"];

export interface UserBrewRecipe {
  id: string;
  name: string;
  method: BrewMethod;
  flavor: string;
  mechanic: string;
  origin: string;
  forkedFrom?: string;
  /** Card code (see cardCode.ts) this recipe started from, so a share can send only what you changed. */
  base?: string;
  coffeeG: number;
  ratioN: number;
  wantedC: number;
  timeS: number;
  grind: Grind;
  bypassG?: number;
  gaggiuino?: string;
  steps: BrewStep[];
  createdAt: string;
  updatedAt: string;
}

export function youOrigin(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `You · ${y}-${m}-${d}`;
}

export function blankRecipe(method: BrewMethod, name?: string): UserBrewRecipe {
  const now = new Date().toISOString();
  const espresso = method === "espresso";
  const cold = method === "coldbrew";
  const moka = method === "moka";
  return {
    id: newRecipeId(),
    name: name?.trim() ?? "",
    method,
    flavor: "",
    mechanic: "",
    origin: youOrigin(),
    coffeeG: espresso ? 18 : cold ? 70 : 15,
    ratioN: espresso ? 2 : moka ? 8 : cold ? 13 : 16,
    wantedC: espresso ? 93 : cold ? 20 : 93,
    timeS: espresso ? 30 : cold ? 12 * 3600 : 180,
    grind: espresso || moka ? "fine" : "medium",
    steps: [{ at: "", title: "", detail: "" }],
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneFromCard(recipe: BrewRecipe, name?: string): UserBrewRecipe {
  const methodName = BREW_METHODS.find((m) => m.id === recipe.method)?.name ?? recipe.method;
  const now = new Date().toISOString();
  return {
    id: newRecipeId(),
    name: name?.trim() || `${methodName} card`,
    method: recipe.method,
    flavor: "",
    mechanic: "",
    origin: youOrigin(),
    forkedFrom: recipe.origin,
    base: cardBody(recipe),
    coffeeG: recipe.coffeeG,
    ratioN: recipe.ratioN,
    wantedC: recipe.wantedC,
    timeS: recipe.timeS,
    grind: recipe.grind,
    bypassG: recipe.bypassG,
    gaggiuino: recipe.method === "espresso" ? recipe.gaggiuino : undefined,
    steps: recipe.steps.map((s) => ({ ...s })),
    createdAt: now,
    updatedAt: now,
  };
}

export function viewUserRecipe(
  mine: UserBrewRecipe,
  kitchenAltitudeM?: number,
  locale: Locale = "en",
  brewerMl?: number,
): BrewRecipe {
  const storedWaterG = Math.round(mine.coffeeG * mine.ratioN) - (mine.bypassG ?? 0);
  let coffeeG = mine.coffeeG;
  let waterG = storedWaterG;
  let bypassG = mine.bypassG;
  let capacity: BrewRecipe["capacity"];
  let steps = mine.steps;
  if (brewerMl != null && brewerMl > 0 && hasCapacity(mine.method)) {
    const fit = fitToBrewer({ coffeeG, waterG, bypassG, cupG: waterG + (bypassG ?? 0), brewerMl });
    ({ coffeeG, waterG, bypassG, capacity } = fit);
    steps = fitSavedSteps(mine.steps, {
      method: mine.method,
      oldWaterG: storedWaterG,
      waterG,
      bypassG: bypassG ?? 0,
      addedBypassG: Math.max(0, (bypassG ?? 0) - (mine.bypassG ?? 0)),
      timeS: mine.timeS,
      locale,
    });
  }
  const boilC =
    kitchenAltitudeM != null && Number.isFinite(kitchenAltitudeM)
      ? Math.round(boilingPointC(kitchenAltitudeM) * 10) / 10
      : undefined;
  const openKettle = mine.method !== "espresso" && mine.method !== "coldbrew";
  let kettleC = mine.wantedC;
  let cappedByBoil = false;
  if (openKettle && boilC != null) {
    const ceiling = Math.round((boilC - 1) * 10) / 10;
    if (mine.wantedC > ceiling) {
      kettleC = ceiling;
      cappedByBoil = true;
    }
  }
  const cupG = waterG + (bypassG ?? 0);
  const ratio = Number.isInteger(mine.ratioN) ? `1:${mine.ratioN}` : `1:${mine.ratioN.toFixed(1)}`;
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
  return {
    method: mine.method,
    roastStyle: "light",
    ratio,
    ratioN: mine.ratioN,
    coffeeG,
    waterG,
    bypassG,
    cupG,
    capacity,
    wantedC: mine.wantedC,
    kettleC,
    boilC,
    cappedByBoil,
    kettleNote: openKettle
      ? cappedByBoil
        ? t("kettle.rolling", { boil: boilC?.toFixed(1) ?? "", wanted: mine.wantedC.toFixed(0) })
        : `${kettleC.toFixed(0)} °C`
      : mine.method === "coldbrew"
        ? t("kettle.cold")
        : t("kettle.espresso"),
    timeLabel:
      mine.method === "espresso"
        ? t("time.espresso", { s: Math.round(mine.timeS) })
        : mine.method === "coldbrew"
          ? t("time.cold", { h: Math.round(mine.timeS / 3600) })
          : formatBrewTime(mine.timeS),
    timeS: mine.timeS,
    grind: mine.grind,
    grindNote: mine.grind.replace("-", " "),
    cardDoseG: mine.coffeeG,
    restLabel: t("brew.yours"),
    origin: mine.origin,
    gaggiuino: mine.method === "espresso" ? mine.gaggiuino : undefined,
    steps,
    why: [
      t("brew.mineSaved", { name: mine.name }),
      mine.forkedFrom ? t("brew.mineForked", { name: mine.forkedFrom }) : t("brew.mineWritten"),
      ...(capacity?.concentrated && bypassG ? [t("why.brewerFit", { ml: capacity.brewerMl, g: bypassG })] : []),
    ],
    sources: [t("brew.mineSource")],
    warnings: [
      ...(cappedByBoil && boilC != null ? [t("brew.warnCapped", { wanted: mine.wantedC.toFixed(0) })] : []),
      ...(capacity && capacity.rounds > 1 ? [t("warn.brewerRounds", { n: capacity.rounds })] : []),
    ],
  };
}

export function loadMine(): UserBrewRecipe[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeRecipe).filter((r): r is UserBrewRecipe => r != null);
  } catch {
    return [];
  }
}

export function saveMine(items: UserBrewRecipe[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* quota / private mode */
  }
}

export function upsertMine(item: UserBrewRecipe): UserBrewRecipe[] {
  const next = { ...item, updatedAt: new Date().toISOString() };
  const items = loadMine();
  const i = items.findIndex((r) => r.id === next.id);
  if (i >= 0) items[i] = next;
  else items.unshift(next);
  saveMine(items);
  return items;
}

export function removeMine(id: string): UserBrewRecipe[] {
  const items = loadMine().filter((r) => r.id !== id);
  saveMine(items);
  return items;
}

export function mineForMethod(method: BrewMethod, items = loadMine()): UserBrewRecipe[] {
  return items.filter((r) => r.method === method);
}

export function serializeRecipe(recipe: UserBrewRecipe): string {
  return JSON.stringify({ kind: USER_RECIPE_KIND, version: USER_RECIPE_VERSION, recipe }, null, 2);
}

/** `extras` rides in the same file: My coffees and the brew journal. */
export function serializePack(recipes: UserBrewRecipe[], extras: { coffees?: unknown[]; journal?: unknown[] } = {}): string {
  return JSON.stringify({ kind: USER_RECIPE_PACK, version: USER_RECIPE_VERSION, recipes, ...extras }, null, 2);
}

export function parseRecipeFile(text: string): UserBrewRecipe[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file is not JSON.");
  }
  if (!raw || typeof raw !== "object") throw new Error("Empty recipe file.");
  const obj = raw as Record<string, unknown>;
  if (obj.kind === USER_RECIPE_PACK && Array.isArray(obj.recipes)) {
    const out = obj.recipes.map(normalizeRecipe).filter((r): r is UserBrewRecipe => r != null);
    const hasExtras = Array.isArray(obj.coffees) || Array.isArray(obj.journal);
    if (!out.length && !hasExtras) throw new Error("No recipes in that pack.");
    return out;
  }
  const one = obj.kind === USER_RECIPE_KIND ? obj.recipe : raw;
  const rec = normalizeRecipe(one);
  if (!rec) throw new Error("That file is not a Kaffe brew recipe.");
  return [rec];
}

export function importRecipes(text: string): UserBrewRecipe[] {
  const incoming = parseRecipeFile(text).map((r) => ({
    ...r,
    id: newRecipeId(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    origin: r.origin.startsWith("You ·") ? r.origin : r.origin,
  }));
  let items = loadMine();
  for (const rec of incoming) {
    items = [rec, ...items];
  }
  saveMine(items);
  return incoming;
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function recipeFileName(recipe: UserBrewRecipe): string {
  const slug = recipe.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || recipe.method}.json`;
}

export function newRecipeId(): string {
  return crypto.randomUUID();
}

export const GRIND_OPTIONS: Grind[] = GRINDS;

/** The steps with the one at `from` moved to `to`; out-of-range moves return the list unchanged. */
const STEP_KINDS: readonly string[] = ["pour", "bloom", "wait", "swirl", "stir", "press", "flip", "open", "close", "remove", "serve"];
const STEP_MOTIONS: readonly string[] = ["swirl", "stir-ns-ew", "spiral", "center", "press", "flip", "stir-round", "break", "skim", "open", "close", "remove", "decant"];

/** The optional timer fields of a stored step, kept only when they are valid (older saves have none). */
function stepMeta(step: Record<string, unknown>): Partial<BrewStep> {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
  const out: Partial<BrewStep> = {};
  if (typeof step.kind === "string" && STEP_KINDS.includes(step.kind)) out.kind = step.kind as BrewStep["kind"];
  if (typeof step.motion === "string" && STEP_MOTIONS.includes(step.motion)) out.motion = step.motion as BrewStep["motion"];
  if (typeof step.note === "string" && step.note.trim()) out.note = step.note.slice(0, 600);
  const pourEndS = num(step.pourEndS);
  const toG = num(step.toG);
  const fromG = num(step.fromG);
  if (pourEndS != null) out.pourEndS = pourEndS;
  if (toG != null) out.toG = toG;
  if (fromG != null) out.fromG = fromG;
  return out;
}

export function moveStep<T>(steps: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return steps;
  const next = [...steps];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function normalizeRecipe(raw: unknown): UserBrewRecipe | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const method = o.method;
  if (typeof method !== "string" || !BREW_METHODS.some((m) => m.id === method)) return null;
  const coffeeG = Number(o.coffeeG);
  const ratioN = Number(o.ratioN);
  const wantedC = Number(o.wantedC);
  const timeS = Number(o.timeS);
  if (![coffeeG, ratioN, wantedC, timeS].every(Number.isFinite)) return null;
  const grind = GRINDS.includes(o.grind as Grind) ? (o.grind as Grind) : "medium";
  const steps = Array.isArray(o.steps)
    ? o.steps
        .map((s) => {
          if (!s || typeof s !== "object") return null;
          const step = s as Record<string, unknown>;
          if (typeof step.title !== "string") return null;
          return {
            at: typeof step.at === "string" ? step.at : "",
            title: step.title,
            detail: typeof step.detail === "string" ? step.detail : "",
            ...stepMeta(step),
          };
        })
        .filter((s): s is BrewStep => s != null)
    : [];
  const now = new Date().toISOString();
  return {
    id: typeof o.id === "string" && o.id ? o.id : newRecipeId(),
    name: typeof o.name === "string" && o.name.trim() ? o.name.trim() : "Untitled",
    method: method as BrewMethod,
    flavor: typeof o.flavor === "string" ? o.flavor : "",
    mechanic: typeof o.mechanic === "string" ? o.mechanic : "",
    origin: typeof o.origin === "string" && o.origin.trim() ? o.origin.trim() : youOrigin(),
    forkedFrom: typeof o.forkedFrom === "string" ? o.forkedFrom : undefined,
    base: typeof o.base === "string" && /^[a-z0-9.~-]{8,160}$/i.test(o.base) ? o.base : undefined,
    coffeeG: clampDose(coffeeG),
    ratioN: clampRatio(ratioN, method as BrewMethod),
    wantedC: Math.max(8, Math.min(100, Math.round(wantedC * 10) / 10)),
    timeS: Math.max(1, Math.round(timeS)),
    grind,
    bypassG: o.bypassG != null && Number.isFinite(Number(o.bypassG)) ? Math.max(0, Math.round(Number(o.bypassG))) : undefined,
    gaggiuino:
      method === "espresso" && typeof o.gaggiuino === "string" && o.gaggiuino.trim()
        ? o.gaggiuino.trim()
        : undefined,
    steps,
    createdAt: typeof o.createdAt === "string" ? o.createdAt : now,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : now,
  };
}
