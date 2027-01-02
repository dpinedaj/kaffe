import { FLAVORS, type FlavorId } from "../../shared/lib/knowledge";
import { JOURNAL_PER_COFFEE } from "../../shared/lib/storage";
import type { TasteBalance, TasteStrength, TasteEntry } from "../../shared/lib/tasteLog";
import type { BrewMethod, Grind } from "./brewCatalogue";
import { snapSetting, grinderById, formatSetting, modelShift } from "./grinders";
import { UNIT_FIXES } from "./grinders.corrections";

export const NOTE_MAX = 280;
const FLAVOR_IDS = new Set<string>(FLAVORS.map((f) => f.id));

/** Brews kept per coffee. Older ones fall off. Defined once in shared/lib/storage. */
export { JOURNAL_PER_COFFEE };
/** A taste saved this soon after a finished brew belongs to that brew. */
const TASTE_WINDOW_MS = 3 * 60 * 60 * 1000;
const KEY = "kaffe.journal.v1";

export interface JournalTaste {
  balance: TasteBalance;
  strength: TasteStrength;
  stars?: number;
  /** Cup note, trimmed, at most NOTE_MAX characters. */
  note?: string;
  flavors?: FlavorId[];
}

/** What a connected scale saw during the brew (absent without a scale). */
export interface JournalActual {
  /** Weighed dose (the recipe's when it was not weighed). */
  doseG: number;
  /** Water that ended up on the scale. */
  waterG: number;
  ratio: number;
  /** Seconds from the start to the end of the drawdown, else to when the brew was closed. */
  timeS: number;
  /** Seconds from the last pour's scheduled end to the end of the drawdown (pour-over / hybrid only). */
  drawdownS?: number;
}

/** A refractometer reading for this brew (extraction yield worked out as the Extract card does). */
export interface JournalExtract {
  /** Brew strength, % TDS. */
  tds: number;
  /** Extraction yield, % of the dose. */
  ey: number;
  /** Which unit the reading was typed in. */
  unit: "tds" | "brix";
  /** The number typed (TDS % or °Bx). */
  reading?: number;
}

export interface JournalEntry {
  /** ISO date-time the brew finished. */
  at: string;
  /** Coffee lot id (`coffee:<id>`). */
  lot: string;
  method: BrewMethod;
  /** Technique or recipe name as shown on the card. */
  recipe: string;
  doseG: number;
  waterG: number;
  /** Water per gram of coffee (1:ratio). */
  ratio: number;
  grind: Grind;
  /** Kitchen grinder dial position, when a grinder was set. */
  setting?: number;
  settingLabel?: string;
  grinderId?: string;
  grinderName?: string;
  taste?: JournalTaste;
  /** Refractometer reading for the same cup, when one was taken. */
  extract?: JournalExtract;
  /** ISO date-time the taste and the reading were saved, so a merge keeps the later of each. Absent on older entries. */
  tasteAt?: string;
  extractAt?: string;
  /** Recipe snapshot, to reopen this brew. */
  technique?: string;
  mineId?: string;
  kettleC?: number;
  timeS?: number;
  /** The dial position Kaffe's model proposed for this brew (before any dial-in override). */
  modelAt?: number;
  /**
   * How `setting` and `modelAt` are counted. 1: today's units, `modelAt` without the start shift (as up to 1.9).
   * 2: `modelAt` with it (written by 1.10.0 and 1.10.1 only). Absent: saved by 1.9 or older, or a newer brew an
   * older version saved again (it drops this field).
   */
  grindModel?: 1 | 2;
  /** The bag's flavour goals when it was brewed. */
  goals?: FlavorId[];
  /** Numbers measured with a scale, when one was connected. */
  actual?: JournalActual;
}

const GRIND_LIST: Grind[] = ["coarse", "medium-coarse", "medium", "medium-fine", "fine"];
const BALANCES: TasteBalance[] = ["sour", "balanced", "bitter"];
const STRENGTHS: TasteStrength[] = ["weak", "right", "strong"];

function normalizeActual(raw: unknown): JournalActual | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const a = raw as Partial<JournalActual>;
  const pos = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
  if (!pos(a.doseG) || !pos(a.waterG) || !pos(a.ratio) || !pos(a.timeS)) return undefined;
  const out: JournalActual = { doseG: a.doseG, waterG: a.waterG, ratio: a.ratio, timeS: a.timeS };
  if (typeof a.drawdownS === "number" && Number.isFinite(a.drawdownS) && a.drawdownS >= 0) out.drawdownS = a.drawdownS;
  return out;
}

function normalizeExtract(raw: unknown): JournalExtract | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const x = raw as Partial<JournalExtract>;
  const pos = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
  if (!pos(x.tds) || !pos(x.ey)) return undefined;
  const out: JournalExtract = { tds: x.tds, ey: x.ey, unit: x.unit === "brix" ? "brix" : "tds" };
  if (pos(x.reading)) out.reading = x.reading;
  return out;
}

function normalizeEntry(raw: unknown): JournalEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<JournalEntry>;
  if (typeof e.at !== "string" || Number.isNaN(Date.parse(e.at))) return null;
  if (typeof e.lot !== "string" || !e.lot || typeof e.method !== "string") return null;
  if (!GRIND_LIST.includes(e.grind as Grind)) return null;
  const nums = [e.doseG, e.waterG, e.ratio];
  if (nums.some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
  const out: JournalEntry = {
    at: e.at,
    lot: e.lot,
    method: e.method,
    recipe: typeof e.recipe === "string" ? e.recipe : "",
    doseG: e.doseG as number,
    waterG: e.waterG as number,
    ratio: e.ratio as number,
    grind: e.grind as Grind,
  };
  if (typeof e.setting === "number" && Number.isFinite(e.setting)) {
    const kind = typeof e.grinderId === "string" ? grinderById(e.grinderId)?.kind : undefined;
    out.setting = kind ? snapSetting(e.setting, kind) : Math.round(e.setting * 100) / 100;
  }
  if (typeof e.settingLabel === "string") out.settingLabel = e.settingLabel;
  if (typeof e.grinderId === "string") out.grinderId = e.grinderId;
  if (typeof e.grinderName === "string") out.grinderName = e.grinderName;
  const t = e.taste;
  if (t && BALANCES.includes(t.balance) && STRENGTHS.includes(t.strength)) {
    out.taste = { balance: t.balance, strength: t.strength };
    if (typeof t.stars === "number") out.taste.stars = t.stars;
    if (typeof t.note === "string" && t.note.trim()) out.taste.note = t.note.trim().slice(0, NOTE_MAX);
    if (Array.isArray(t.flavors)) {
      const fl = t.flavors.filter((f): f is FlavorId => typeof f === "string" && FLAVOR_IDS.has(f)).slice(0, 3);
      if (fl.length) out.taste.flavors = fl;
    }
  }
  if (typeof e.technique === "string" && e.technique) out.technique = e.technique;
  if (typeof e.mineId === "string" && e.mineId) out.mineId = e.mineId;
  if (typeof e.kettleC === "number" && Number.isFinite(e.kettleC)) out.kettleC = e.kettleC;
  if (typeof e.modelAt === "number" && Number.isFinite(e.modelAt)) out.modelAt = Math.round(e.modelAt * 100) / 100;
  if (e.grindModel === 1 || e.grindModel === 2) out.grindModel = e.grindModel;
  else {
    // A mill whose unit was corrected saved whole numbers of the dial; they are ticks now. A label in number.tick
    // ("4.0") shows the brew is counted in ticks already; 1.9 keeps the label when it drops `grindModel`.
    const inTicks = /^\d+\.\d( ·|$)/.test(out.settingLabel ?? "");
    const fix = out.grinderId && !inTicks ? UNIT_FIXES[out.grinderId] : undefined;
    if (fix) {
      if (typeof e.setting === "number" && Number.isFinite(e.setting)) out.setting = Math.round(e.setting * fix.perNumber);
      if (out.modelAt != null) out.modelAt = Math.round(out.modelAt * fix.perNumber);
      if (out.setting != null) out.settingLabel = formatSetting(out.setting, fix.kind);
    }
    out.grindModel = 1;
  }
  if (Array.isArray(e.goals)) {
    const g = e.goals.filter((f): f is FlavorId => typeof f === "string" && FLAVOR_IDS.has(f));
    if (g.length) out.goals = g;
  }
  if (typeof e.timeS === "number" && Number.isFinite(e.timeS)) out.timeS = e.timeS;
  const actual = normalizeActual(e.actual);
  if (actual) out.actual = actual;
  const extract = normalizeExtract(e.extract);
  if (extract) out.extract = extract;
  const time = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
  if (out.taste && time(e.tasteAt)) out.tasteAt = e.tasteAt;
  if (out.extract && time(e.extractAt)) out.extractAt = e.extractAt;
  return out;
}

/** Newest first; at most `keep` per lot. */
export function trimJournal(entries: JournalEntry[], keep = JOURNAL_PER_COFFEE): JournalEntry[] {
  const sorted = entries.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const seen = new Map<string, number>();
  return sorted.filter((e) => {
    const n = (seen.get(e.lot) ?? 0) + 1;
    seen.set(e.lot, n);
    return n <= keep;
  });
}

export function loadJournal(): JournalEntry[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? trimJournal(parsed.map(normalizeEntry).filter((e): e is JournalEntry => e != null)) : [];
  } catch {
    return [];
  }
}

export function saveJournal(entries: JournalEntry[]): JournalEntry[] {
  const next = trimJournal(entries);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
  return next;
}

/**
 * A new brew as it is stored: `modelAt` counted as up to 1.9, so that it still reads right after an older version
 * has saved the journal without the fields it does not know.
 */
function toStore(e: JournalEntry): JournalEntry {
  const modelAt = e.modelAt == null ? undefined : e.modelAt - modelShift(e.grinderId, e.method, e.lot);
  return { ...e, ...(modelAt == null ? {} : { modelAt }), grindModel: 1 };
}

/** Record a finished brew. */
export function recordBrew(entry: JournalEntry, items = loadJournal()): JournalEntry[] {
  return saveJournal([toStore(entry), ...items]);
}

/**
 * A cup was tasted. If a brew for this lot finished within a few hours and has no taste yet, the taste
 * joins it; otherwise `fallback` (built from the current card) is recorded with the taste.
 */
export function recordTaste(
  lot: string,
  taste: JournalTaste,
  fallback: JournalEntry,
  now = new Date(),
  items = loadJournal(),
): JournalEntry[] {
  const idx = items.findIndex(
    (e) => e.lot === lot && !e.taste && now.getTime() - Date.parse(e.at) >= 0 && now.getTime() - Date.parse(e.at) <= TASTE_WINDOW_MS,
  );
  if (idx >= 0) {
    const next = items.slice();
    next[idx] = { ...next[idx], taste, tasteAt: now.toISOString() };
    return saveJournal(next);
  }
  return saveJournal([{ ...toStore(fallback), at: now.toISOString(), taste, tasteAt: now.toISOString() }, ...items]);
}

/**
 * A refractometer reading for the brew that finished at `at` (the same entry the taste joins, never a second one).
 * Without such an entry nothing is written here: the reading then lives only in the extract history.
 */
export function recordExtract(
  lot: string,
  at: string,
  extract: JournalExtract,
  items = loadJournal(),
  now = new Date(),
): JournalEntry[] {
  const idx = items.findIndex((e) => e.lot === lot && e.at === at);
  if (idx < 0) return items;
  const next = items.slice();
  // Always later than the reading being corrected, even if that one came from a device whose clock runs ahead.
  const was = Date.parse(next[idx].extractAt ?? "") || 0;
  next[idx] = { ...next[idx], extract, extractAt: new Date(Math.max(now.getTime(), was + 1)).toISOString() };
  return saveJournal(next);
}

export function journalForLot(lot: string, items: JournalEntry[]): JournalEntry[] {
  return items.filter((e) => e.lot === lot);
}

export function removeJournalForLot(lot: string, items = loadJournal()): JournalEntry[] {
  return saveJournal(items.filter((e) => e.lot !== lot));
}

/** Merge imported entries (skip ones already present by lot + time) and trim. */
export function mergeJournal(existing: JournalEntry[], incoming: unknown): { items: JournalEntry[]; added: number } {
  const have = new Set(existing.map((e) => `${e.lot}|${e.at}`));
  const fresh = (Array.isArray(incoming) ? incoming : [])
    .map(normalizeEntry)
    .filter((e): e is JournalEntry => e != null && !have.has(`${e.lot}|${e.at}`));
  const items = trimJournal([...fresh, ...existing]);
  const kept = new Set(items.map((e) => `${e.lot}|${e.at}`));
  return { items, added: fresh.filter((e) => kept.has(`${e.lot}|${e.at}`)).length };
}

/** Chart point: grind as dial position when every brew used the same grinder with a setting, else a 1 (fine) – 5 (coarse) step. */
export interface DialPoint {
  n: number;
  at: string;
  grind: number;
  ratio: number;
  entry: JournalEntry;
  balance?: TasteBalance;
}

/** The entry's dial value snapped to its grinder's notch (old entries stored float noise). */
export function snapped(e: JournalEntry): number {
  const kind = grinderById(e.grinderId)?.kind;
  const v = e.setting as number;
  return kind ? snapSetting(v, kind) : Math.round(v * 100) / 100;
}

export const GRIND_STEP_ORDER = GRIND_LIST;

export function dialSeries(entriesNewestFirst: JournalEntry[]): { points: DialPoint[]; grindUnit: "setting" | "step" } {
  const asc = entriesNewestFirst.slice().reverse();
  const grinders = new Set(asc.map((e) => e.grinderId));
  const useSetting = asc.length > 0 && asc.every((e) => e.setting != null) && grinders.size === 1;
  const points: DialPoint[] = asc.map((e, i) => ({
    n: i + 1,
    at: e.at,
    entry: e,
    grind: useSetting ? snapped(e) : 5 - GRIND_LIST.indexOf(e.grind),
    ratio: Math.round(e.ratio * 10) / 10,
    balance: e.taste?.balance,
  }));
  return { points, grindUnit: useSetting ? "setting" : "step" };
}

/**
 * Brews logged before notes were kept in the journal: fill a tasted brew's missing note, stars and flavours from
 * the taste log entry for the same lot and verdict, saved at the brew's time or within the taste window after it.
 */
export function withTasteNotes(entries: JournalEntry[], tastes: readonly TasteEntry[]): JournalEntry[] {
  const used = new Set<TasteEntry>();
  return entries.map((e) => {
    const tt = e.taste;
    if (!tt || (tt.note && tt.flavors?.length && tt.stars != null)) return e;
    const at = Date.parse(e.at);
    const hit = tastes.find((x) => {
      if (used.has(x) || x.lot !== e.lot || x.balance !== tt.balance || x.strength !== tt.strength) return false;
      const d = Date.parse(x.at) - at;
      return d >= -60_000 && d <= TASTE_WINDOW_MS;
    });
    if (!hit) return e;
    used.add(hit);
    const taste: JournalTaste = { ...tt };
    if (!taste.note && hit.note) taste.note = hit.note;
    if (taste.stars == null && hit.stars != null) taste.stars = hit.stars;
    if (!taste.flavors?.length && hit.flavors?.length) taste.flavors = hit.flavors;
    return { ...e, taste };
  });
}
