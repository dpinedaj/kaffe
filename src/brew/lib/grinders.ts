import { bedResistsDose, type BrewMethod, type Grind } from "./brewCatalogue";
import { GRINDER_CATALOG } from "./grinders.catalog";
import { COMMUNITY_GRINDERS } from "./communityPacks";
import { UNIT_FIXES, V60_START_SHIFTS } from "./grinders.corrections";
import { loadCoffees, lotOf, offsetOf } from "./coffees";

const KEY = "kaffe.grinder";

/** Honest Coffee Guide brew-method bands, used as a starting card — not a lock. */
export type GrindBandId =
  | "espresso"
  | "moka"
  | "aeropress"
  | "v60"
  | "pourOver"
  | "steep"
  | "frenchPress"
  | "coldBrew"
  | "cupping";

export type SettingKind = "clicks" | "dial" | "niche" | "dotted" | "letters" | "rotation" | "ticks" | "label";

export interface GrindBand {
  lo: number;
  hi: number;
}

export interface Grinder {
  id: string;
  brand: string;
  name: string;
  kind: SettingKind;
  /** How to read the number: clicks from chirp, Baratza step, Niche ring… */
  unit: string;
  note?: string;
  source: string;
  minSafe?: number;
  /**
   * `letters`: micro letters per macro number (Vario A–W = 23); stored as (macro − 1) × steps + letter.
   * `rotation`: numbers per full turn (Eureka Mignon 0–5 = 6); stored as turns × steps + number.
   */
  steps?: number;
  /** `rotation` only: how HCG writes turn and number, "1+3.5" or "1/30". */
  sep?: "+" | "/";
  aliases?: string[];
  /** GitHub username, for grinders added through community/grinders/. */
  contributor?: string;
  bands: Partial<Record<GrindBandId, GrindBand>>;
}

export interface GrindSetting {
  grinder: Grinder;
  band: GrindBandId;
  lo: number;
  hi: number;
  /** The number to turn to; on the mill's own notch once corrected. */
  at: number;
  /** Kaffe's own number for the same brew, without the person's correction. */
  kaffe: number;
  label: string;
}

/** Position inside an HCG *method* band. The band is already V60 / steep / espresso — do not sit on the fine edge. */
const GRIND_T: Record<Grind, number> = {
  fine: 0.3,
  "medium-fine": 0.45,
  medium: 0.58,
  "medium-coarse": 0.74,
  coarse: 0.9,
};

const BRAND_ALIASES: Record<string, string[]> = {
  "1Zpresso": ["1z", "1zpresso"],
  "Breville (Sage)": ["breville", "sage"],
  Timemore: ["timemore", "chestnut"],
  Turin: ["turin", "df64", "df54", "df83"],
  KINGrinder: ["kingrinder", "king"],
  "Mahlkönig": ["mahlkonig", "mahlkoenig", "ek43"],
  "Cera+": ["cera", "cera+", "cge", "cge01"],
  Flair: ["flair", "royal"],
  "Option-O": ["option-o", "lagom"],
};

/** Honest Coffee Guide starting settings. Zero / chirp is burrs touching unless noted. */
export const GRINDERS: Grinder[] = [...GRINDER_CATALOG, ...COMMUNITY_GRINDERS].map(fixUnits);

function fixUnits(g: Grinder): Grinder {
  const fix = UNIT_FIXES[g.id];
  if (!fix) return g;
  const scale = (v: number) => Math.round(v * fix.perNumber);
  const bands = Object.fromEntries(
    Object.entries(g.bands).map(([id, b]) => [id, { lo: scale(b.lo), hi: scale(b.hi) }]),
  ) as Grinder["bands"];
  return { ...g, kind: fix.kind, unit: fix.unit, bands };
}

/**
 * Mills the maker sells for filter, not espresso. HCG still extrapolates an
 * espresso band for them from the micron chart, but the steps are too coarse
 * (or the burrs too loose) to dial a shot — the ESP sibling is the espresso one.
 */
export const FILTER_ONLY_GRINDERS: ReadonlySet<string> = new Set([
  "baratza-encore",
  "baratza-maestro",
  "baratza-maestro-plus",
  "baratza-starbucks-barista",
  "baratza-virtuoso",
  "baratza-virtuoso-plus",
  "capresso-infinity",
  "capresso-infinity-plus",
  "bellelife-electric-coffee-grinder",
  "cores-cone-grinder-c330",
  "fellow-ode-brew-grinder-gen-1",
  "fellow-ode-brew-grinder-gen-2",
  "fuji-royal-r-220",
  "hario-mini-mill-plus",
  "hario-mini-mill-slim",
  "hario-mini-mill-slim-pro",
  "hario-smart-g",
  "hario-v60-evc-8b",
  "hario-v60-evcg-8b-e",
  "javapresse-manual-coffee-grinder",
  "melitta-molino",
  "oxo-conical-burr-coffee-grinder",
  "wilfa-balance",
  "wilfa-svart",
  "wilfa-svart-aroma",
  "1zpresso-jx",
  "1zpresso-jx-s",
  "1zpresso-zp6",
  "1zpresso-zp6-special",
  "kingrinder-p0",
  "kingrinder-p1",
  "kingrinder-p2",
  "timemore-c2",
  "timemore-c2-fold",
  "timemore-c2-max",
  "timemore-c2-max-pro",
  "timemore-c3",
  "timemore-c3-max",
  "timemore-c3-max-pro",
  "timemore-c3-pro",
  "timemore-c3s",
  "timemore-c3s-pro",
  "timemore-c5-pro",
  "timemore-g1",
  "timemore-g1-plus",
  "timemore-nano",
  "timemore-slim",
  "timemore-x-millab-m01",
  "timemore-sculptor-064",
  "timemore-sculptor-078",
  "xbloom-studio",
]);

export function grinderById(id: string | undefined): Grinder | undefined {
  if (!id) return undefined;
  return GRINDERS.find((g) => g.id === id);
}

/** Can dial a shot: charted espresso band and not a filter-only mill. */
export function grindsEspresso(g: Grinder): boolean {
  return g.bands.espresso != null && !FILTER_ONLY_GRINDERS.has(g.id);
}

/** Espresso lists espresso-capable mills only; every other method takes any charted grinder. */
export function grinderFitsMethod(g: Grinder, method: BrewMethod): boolean {
  if (method === "espresso") return grindsEspresso(g);
  return true;
}

export function grindersForMethod(method: BrewMethod): Grinder[] {
  return GRINDERS.filter((g) => grinderFitsMethod(g, method));
}

export function grindersByBrand(pool: Grinder[] = GRINDERS): { brand: string; grinders: Grinder[] }[] {
  const map = new Map<string, Grinder[]>();
  for (const g of pool) {
    const list = map.get(g.brand) ?? [];
    list.push(g);
    map.set(g.brand, list);
  }
  return [...map.entries()].map(([brand, grinders]) => ({ brand, grinders }));
}

export function normalizeGrindQuery(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();
}

function haystack(g: Grinder): string {
  const extra = BRAND_ALIASES[g.brand] ?? [];
  return normalizeGrindQuery([g.brand, g.name, g.id, ...(g.aliases ?? []), ...extra].join(" "));
}

/** Levenshtein distance, bailing out once it passes `max`. */
function editDistanceWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** Substring, the same with spaces squeezed out ("c3esp"), or one typo on a whole word ("chesnut"). */
function tokenHits(token: string, hay: string, compactHay: string, words: string[]): boolean {
  if (hay.includes(token) || compactHay.includes(token)) return true;
  if (token.length < 4) return false;
  return words.some((w) => w.length >= 4 && editDistanceWithin(token, w, 1));
}

export function searchGrinders(query: string, pool: Grinder[] = GRINDERS): Grinder[] {
  const q = normalizeGrindQuery(query);
  if (!q) return pool;
  const tokens = q.split(" ");
  const hits = pool.filter((g) => {
    const hay = haystack(g);
    const compactHay = hay.replace(/\s+/g, "");
    const words = hay.split(" ");
    return tokens.every((t) => tokenHits(t, hay, compactHay, words));
  });
  const compact = q.replace(/\s+/g, "");
  return hits.sort((a, b) => scoreGrinder(b, compact) - scoreGrinder(a, compact));
}

function scoreGrinder(g: Grinder, compact: string): number {
  const id = normalizeGrindQuery(g.id).replace(/\s+/g, "");
  const name = normalizeGrindQuery(g.name).replace(/\s+/g, "");
  const brand = normalizeGrindQuery(g.brand).replace(/\s+/g, "");
  if (id === compact || name === compact) return 100;
  if (name.startsWith(compact)) return 80;
  if (brand.startsWith(compact)) return 60;
  if (id.includes(compact)) return 40;
  return 10;
}

export function bandForMethod(method: BrewMethod): GrindBandId {
  if (method === "espresso") return "espresso";
  if (method === "moka") return "moka";
  if (method === "aeropress") return "aeropress";
  if (method === "frenchpress") return "frenchPress";
  if (method === "coldbrew") return "coldBrew";
  if (method === "cupping") return "cupping";
  if (method === "siphon") return "steep";
  // Phin: medium grind, gravity drip through a metal plate. Closest band is pour-over.
  if (method === "batch" || method === "phin") return "pourOver";
  if (method === "chemex") return "pourOver";
  if (method === "switch" || method === "clever") return "steep";
  return "v60";
}

/** Pour-over, espresso, moka, Switch, Clever: bed depth moves grind. Full immersion does not. */
export function grindFollowsDose(method: BrewMethod): boolean {
  return bedResistsDose(method);
}

/**
 * Extra band position from cup dose vs the card. Residual after the recipe word
 * already jumped at 1.45× / 0.7×, so we do not double-count.
 */
export function doseGrindT(
  method: BrewMethod,
  coffeeG: number | undefined,
  cardDoseG: number | undefined,
): number {
  if (!grindFollowsDose(method)) return 0;
  if (coffeeG == null || cardDoseG == null || !(cardDoseG > 0) || !(coffeeG > 0)) return 0;
  let r = coffeeG / cardDoseG;
  if (r >= 1.45) r /= 1.45;
  else if (r <= 0.7) r /= 0.7;
  if (Math.abs(Math.log(r)) < 0.04) return 0;
  const t = 0.35 * Math.log(r);
  return Math.max(-0.14, Math.min(0.14, t));
}

export function settingAt(lo: number, hi: number, grind: Grind, minSafe?: number, extraT = 0): number {
  let t = (GRIND_T[grind] ?? 0.52) + extraT;
  t = Math.max(0.18, Math.min(0.94, t));
  let at = lo + t * (hi - lo);
  if (minSafe != null) at = Math.max(minSafe, at);
  return at;
}

export function formatDotted(ticks: number): string {
  const t = Math.max(0, Math.round(ticks));
  const r = Math.floor(t / 100);
  const n = Math.floor((t % 100) / 10);
  const c = t % 10;
  return `${r}.${n}.${c}`;
}

function formatLetters(value: number, steps: number): string {
  const v = Math.max(0, Math.round(value));
  return `${Math.floor(v / steps) + 1}${String.fromCharCode(65 + (v % steps))}`;
}

function formatRotation(value: number, steps: number, sep: string): string {
  const v = Math.max(0, Math.round(value * 2) / 2);
  const turns = Math.floor(v / steps);
  const n = v - turns * steps;
  const num = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return turns > 0 ? `${turns}${sep}${num}` : num;
}

export function formatSetting(value: number, kind: SettingKind, grinder?: Pick<Grinder, "steps" | "sep">): string {
  if (kind === "dotted") return formatDotted(value);
  if (kind === "letters" && grinder?.steps) return formatLetters(value, grinder.steps);
  if (kind === "rotation" && grinder?.steps) return formatRotation(value, grinder.steps, grinder.sep ?? "+");
  if (kind === "niche" || kind === "clicks") return String(Math.round(value));
  if (kind === "ticks") {
    const v = Math.max(0, Math.round(value));
    return `${Math.floor(v / 10)}.${v % 10}`;
  }
  const rounded = Math.round(value * 2) / 2;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** How far Kaffe's number on `band` sits from the plain chart position, in the mill's units (see corrections). */
export function startShift(grinderId: string | undefined, band: GrindBandId): number {
  const s = band === "v60" && grinderId ? V60_START_SHIFTS[grinderId] : undefined;
  const grinder = s && grinderById(grinderId);
  return s && grinder ? s.notches * notchFor(grinder.kind) : 0;
}

/**
 * What a journal entry's `modelAt` counted as up to 1.9 (`grindModel` 1 or none) lacks of today's number: the start
 * shift. Nothing for a brew counted with an old offset, the mill's or its coffee's: that number already is the old one.
 */
export function modelShift(grinderId: string | undefined, method: BrewMethod, lot: string): number {
  if (!grinderId || (!UNIT_FIXES[grinderId] && (legacyOffset(grinderId) || coffeeOffset(lot, grinderId)))) return 0;
  return startShift(grinderId, bandForMethod(method));
}

/** The finest setting the app will show: the burr-safe stop, else the mill's zero. */
export function finestSetting(grinder: Grinder): number {
  return grinder.minSafe ?? 0;
}

export function resolveGrindSetting(
  grinderId: string | undefined,
  method: BrewMethod,
  grind: Grind,
  opts?: { coffeeG?: number; cardDoseG?: number; nudgeT?: number; correction?: Correction },
): GrindSetting | undefined {
  const grinder = grinderById(grinderId);
  if (!grinder || grinder.kind === "label" || !grinderFitsMethod(grinder, method)) return undefined;
  const bandId = bandForMethod(method);
  const range = grinder.bands[bandId];
  if (!range) return undefined;
  const extraT = doseGrindT(method, opts?.coffeeG, opts?.cardDoseG) + (opts?.nudgeT ?? 0);
  const chart = settingAt(range.lo, range.hi, grind, grinder.minSafe, extraT);
  const shift = startShift(grinder.id, bandId);
  const floor = finestSetting(grinder);
  const kaffe = Math.max(floor, chart + shift);
  const c = opts?.correction;
  let at = kaffe;
  // An untouched old offset counts as 1.9 did: a share of this brewer's own range, from the chart position.
  if (c?.steps) at = Math.max(floor, settingAt(range.lo, range.hi, grind, grinder.minSafe, extraT + c.steps * LEGACY_STEP_T));
  // A correction moves whole notches from the notch Kaffe's own number shows.
  else if (c && (c.d || c.chart)) at = Math.max(floor, snapSetting(c.chart ? chart : kaffe, grinder.kind) + c.d);
  // A corrected start outside the chart widens the usual range, so Kaffe's own number is never "past" it.
  const lo = shift ? Math.min(range.lo, snapSetting(kaffe, grinder.kind)) : range.lo;
  const hi = shift ? Math.max(range.hi, snapSetting(kaffe, grinder.kind)) : range.hi;
  return { grinder, band: bandId, lo, hi, at, kaffe, label: labelFor(grinder, lo, hi, at) };
}

function labelFor(grinder: Grinder, lo: number, hi: number, at: number): string {
  const mid = formatSetting(at, grinder.kind, grinder);
  const loS = formatSetting(lo, grinder.kind, grinder);
  const hiS = formatSetting(hi, grinder.kind, grinder);
  const noun = grinder.kind === "clicks" ? "clicks" : "";
  const core = noun ? `${mid} ${noun}` : mid;
  return loS === hiS ? core : `${core} · ${loS}–${hiS}`;
}

/** The same band with the dial moved to an exact (snapped) value, e.g. one taken from a past cup. */
export function withSettingAt(setting: GrindSetting, value: number): GrindSetting {
  const at = snapSetting(value, setting.grinder.kind);
  return { ...setting, at, label: labelFor(setting.grinder, setting.lo, setting.hi, at) };
}

/** One named grind (fine … coarse) is about this much of a method band. */
const GRIND_STEP_T = 0.14;

/** Smallest move the grinder's own scale can show. */
export function notchFor(kind: SettingKind): number {
  return kind === "dial" || kind === "rotation" ? 0.5 : 1;
}

export interface GrindStep {
  from: string;
  to: string;
  clicks: boolean;
}

/** Round a dial value to the grinder's own notch, so it never carries float noise. */
export function snapSetting(value: number, kind: SettingKind): number {
  const notch = notchFor(kind);
  return Math.round(value / notch) * notch;
}

/**
 * Numeric form of one step finer / coarser (`dir` 1 = finer), starting from `setting.at`.
 * At least one notch. It may pass the chart's range; only the burr-safe stop (or zero) holds it.
 */
export function stepGrindValue(setting: GrindSetting, dir: -1 | 1): { from: number; to: number } | undefined {
  const { grinder, lo, hi } = setting;
  const notch = notchFor(grinder.kind);
  const from = snapSetting(setting.at, grinder.kind);
  let to = snapSetting(from - dir * GRIND_STEP_T * (hi - lo), grinder.kind);
  if (to === from) to = from - dir * notch;
  to = Math.max(finestSetting(grinder), to);
  if (Math.abs(to - from) < notch / 2) return undefined;
  return { from, to };
}

/**
 * Where "one step finer / coarser" lands on the kitchen grinder (`dir` 1 = finer).
 * At least one notch, never past the burr-safe stop.
 */
export function stepGrindSetting(setting: GrindSetting, dir: -1 | 1): GrindStep | undefined {
  const step = stepGrindValue(setting, dir);
  if (!step) return undefined;
  const { grinder } = setting;
  return {
    from: formatSetting(step.from, grinder.kind, grinder),
    to: formatSetting(step.to, grinder.kind, grinder),
    clicks: grinder.kind === "clicks",
  };
}

/** Tip vars for a grind step: the grind word, plus the setting when a grinder is set. */
export function grindStepVars(
  grind: Grind,
  setting: GrindSetting | undefined,
  dir: -1 | 1,
): Record<string, string | number> {
  const step = setting && stepGrindSetting(setting, dir);
  if (!step) return { grind };
  return { grind, setting: step.to, from: step.from, clicks: step.clicks ? 1 : 0 };
}

export function grindNoteWithSetting(grindNote: string, setting: GrindSetting | undefined): string {
  if (!setting) return grindNote;
  return `${grindNote} · ${setting.label}`;
}

export function loadKitchenGrinder(): string | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    return grinderById(raw) ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function saveKitchenGrinder(id: string | undefined): void {
  try {
    if (!id) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, id);
  } catch {
    /* quota / private mode */
  }
}

/**
 * A person's correction for one mill: `d` in the mill's own units, added to Kaffe's number on every brewer.
 * `chart` marks one carried over from before the start corrections: it counts from the chart position, so the
 * number that person saw does not move.
 * `steps` is an offset saved up to 1.9 that nobody has changed since: each brewer shows what 1.9 showed, and `d`
 * and `chart` are not used (1.10.1 reads them). The first − or + or typed number replaces it with a plain `d`.
 */
export interface Correction {
  d: number;
  chart?: boolean;
  steps?: number;
  /** ISO time it was saved. */
  at?: string;
}

const CORRECTION_KEY = "kaffe.grinderCorrection.v2";
/** The −3…+3 steps saved up to 1.9. Read, never written: an older version keeps working with them. */
const OFFSET_KEY = "kaffe.grinderOffset.v1";
/** What one of those steps was: 0.07 of the method's range. */
const LEGACY_STEP_T = 0.07;
const LEGACY_MAX = 3;

function loadMap(key: string): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(key);
    const o = raw ? JSON.parse(raw) : {};
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

function clampSteps(steps: number): number {
  return Math.max(-LEGACY_MAX, Math.min(LEGACY_MAX, Math.round(steps)));
}

export function legacyOffset(id: string): number {
  const v = Number(loadMap(OFFSET_KEY)[id]);
  return Number.isFinite(v) ? clampSteps(v) : 0;
}

/** The offset a saved coffee still carries from 1.9 for this mill. 1.9 could remove the mill's and leave this one. */
function coffeeOffset(lot: string, grinderId: string): number {
  const last = loadCoffees().find((c) => lotOf(c.id) === lot)?.last;
  return clampSteps(offsetOf(last, grinderId) ?? 0);
}

export function correctionFromOffset(id: string, steps: number): Correction {
  const grinder = grinderById(id);
  const n = clampSteps(steps);
  if (!grinder || !n) return { d: 0 };
  // The notches the steps moved a medium V60.
  const range = grinder.bands.v60 ?? grinder.bands.pourOver;
  const at = (k: number) => snapSetting(settingAt(range!.lo, range!.hi, "medium", grinder.minSafe, k * LEGACY_STEP_T), grinder.kind);
  const d = range ? at(n) - at(0) : 0;
  // A mill whose unit was wrong showed no true number to keep: its steps count from the corrected start.
  return UNIT_FIXES[id] ? { d } : { d, chart: true, steps: n };
}

function storedCorrection(id: string): Correction | undefined {
  const x = loadMap(CORRECTION_KEY)[id] as Partial<Correction> | undefined;
  if (!x || typeof x.d !== "number" || !Number.isFinite(x.d)) return undefined;
  const steps = typeof x.steps === "number" && Number.isFinite(x.steps) ? clampSteps(x.steps) : 0;
  return { d: x.d, ...(x.chart === true ? { chart: true } : {}), ...(steps ? { steps } : {}), ...(typeof x.at === "string" ? { at: x.at } : {}) };
}

export function loadCorrection(id: string | undefined): Correction {
  if (!id) return { d: 0 };
  return storedCorrection(id) ?? correctionFromOffset(id, legacyOffset(id));
}

/** A zero is stored too, so that "back to Kaffe's number" is not undone by an old offset. */
export function saveCorrection(id: string | undefined, c: Correction, now = new Date()): void {
  if (!id) return;
  try {
    const all = loadMap(CORRECTION_KEY);
    all[id] = { d: c.d, ...(c.chart ? { chart: true } : {}), ...(c.steps ? { steps: c.steps } : {}), at: now.toISOString() };
    localStorage.setItem(CORRECTION_KEY, JSON.stringify(all));
  } catch {
    /* quota / private mode */
  }
}

/**
 * The correction to show for a saved coffee from before, which carries its own offset. The offset counts only when
 * this mill has nothing saved at all, and it is kept for the mill unless `otherStoresZero`: another coffee of the
 * mill stores 0, and saving it would move that coffee too.
 */
export function adoptCoffeeOffset(id: string | undefined, steps: number | undefined, otherStoresZero = false): Correction {
  if (!id || !steps || storedCorrection(id) || loadMap(OFFSET_KEY)[id] !== undefined) return loadCorrection(id);
  const c = correctionFromOffset(id, steps);
  if (!otherStoresZero) saveCorrection(id, c);
  return c;
}

/** "This is the number that worked": the correction that makes `setting` show `value`. */
export function correctionFor(setting: GrindSetting, value: number): Correction {
  const at = Math.max(finestSetting(setting.grinder), snapSetting(value, setting.grinder.kind));
  return { d: at - snapSetting(setting.kaffe, setting.grinder.kind) };
}

/** One press finer (`dir` -1) or coarser (1) from what `setting` (resolved with `current`) shows. */
export function nudgeCorrection(setting: GrindSetting, current: Correction, dir: -1 | 1): Correction {
  const notch = notchFor(setting.grinder.kind);
  const floor = finestSetting(setting.grinder);
  const shown = snapSetting(setting.at, setting.grinder.kind);
  // The first press on an old offset: one notch from what this brewer shows, and a plain correction from then on.
  if (current.steps) {
    if (dir < 0 && shown <= floor) return current;
    return correctionFor(setting, shown + dir * notch);
  }
  if (shown > floor) return { ...current, d: current.d + dir * notch };
  if (dir < 0) return current;
  // Held at the floor (the stored number may point below it here): count from what is shown.
  const from = current.chart ? setting.kaffe - startShift(setting.grinder.id, setting.band) : setting.kaffe;
  return { ...current, d: floor + notch - snapSetting(from, setting.grinder.kind) };
}

/** A typed number in the mill's own notation, or undefined when it is not one. */
export function parseSetting(text: string, grinder: Pick<Grinder, "kind" | "steps" | "sep">): number | undefined {
  const s = text.trim().toUpperCase().replace(/,/g, ".");
  let m: RegExpMatchArray | null;
  switch (grinder.kind) {
    case "clicks":
    case "niche":
      return /^\d+$/.test(s) ? Number(s) : undefined;
    case "dial":
      return /^\d+(\.[05])?$/.test(s) ? Number(s) : undefined;
    case "ticks":
      m = s.match(/^(\d+)(?:\.(\d))?$/);
      return m ? Number(m[1]) * 10 + Number(m[2] ?? 0) : undefined;
    case "dotted":
      m = s.match(/^(\d+)\.(\d)\.(\d)$/);
      return m ? Number(m[1]) * 100 + Number(m[2]) * 10 + Number(m[3]) : undefined;
    case "letters":
      m = s.match(/^(\d+)([A-Z])$/);
      return m && grinder.steps && m[2].charCodeAt(0) - 65 < grinder.steps && Number(m[1]) > 0
        ? (Number(m[1]) - 1) * grinder.steps + m[2].charCodeAt(0) - 65
        : undefined;
    case "rotation": {
      if (/^\d+(\.[05])?$/.test(s)) return Number(s);
      m = s.match(grinder.sep === "/" ? /^(\d+)\/(\d+(?:\.[05])?)$/ : /^(\d+)\+(\d+(?:\.[05])?)$/);
      return m && grinder.steps ? Number(m[1]) * grinder.steps + Number(m[2]) : undefined;
    }
    default:
      return undefined;
  }
}
