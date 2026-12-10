import type { TasteBalance, TasteStrength } from "../../shared/lib/tasteLog";
import type { BrewMethod, Grind } from "./brewCatalogue";

/** Brews kept per coffee. Older ones fall off. */
export const JOURNAL_PER_COFFEE = 20;
/** A taste saved this soon after a finished brew belongs to that brew. */
const TASTE_WINDOW_MS = 3 * 60 * 60 * 1000;
const KEY = "kaffe.journal.v1";

export interface JournalTaste {
  balance: TasteBalance;
  strength: TasteStrength;
  stars?: number;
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
}

const GRIND_LIST: Grind[] = ["coarse", "medium-coarse", "medium", "medium-fine", "fine"];
const BALANCES: TasteBalance[] = ["sour", "balanced", "bitter"];
const STRENGTHS: TasteStrength[] = ["weak", "right", "strong"];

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
  if (typeof e.setting === "number" && Number.isFinite(e.setting)) out.setting = e.setting;
  if (typeof e.settingLabel === "string") out.settingLabel = e.settingLabel;
  if (typeof e.grinderId === "string") out.grinderId = e.grinderId;
  if (typeof e.grinderName === "string") out.grinderName = e.grinderName;
  const t = e.taste;
  if (t && BALANCES.includes(t.balance) && STRENGTHS.includes(t.strength)) {
    out.taste = { balance: t.balance, strength: t.strength };
    if (typeof t.stars === "number") out.taste.stars = t.stars;
  }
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

/** Record a finished brew. */
export function recordBrew(entry: JournalEntry, items = loadJournal()): JournalEntry[] {
  return saveJournal([entry, ...items]);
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
    next[idx] = { ...next[idx], taste };
    return saveJournal(next);
  }
  return saveJournal([{ ...fallback, at: now.toISOString(), taste }, ...items]);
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
  balance?: TasteBalance;
}

export function dialSeries(entriesNewestFirst: JournalEntry[]): { points: DialPoint[]; grindUnit: "setting" | "step" } {
  const asc = entriesNewestFirst.slice().reverse();
  const grinders = new Set(asc.map((e) => e.grinderId));
  const useSetting = asc.length > 0 && asc.every((e) => e.setting != null) && grinders.size === 1;
  const points = asc.map((e, i) => ({
    n: i + 1,
    at: e.at,
    grind: useSetting ? (e.setting as number) : 5 - GRIND_LIST.indexOf(e.grind),
    ratio: Math.round(e.ratio * 10) / 10,
    balance: e.taste?.balance,
  }));
  return { points, grindUnit: useSetting ? "setting" : "step" };
}
