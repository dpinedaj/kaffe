import type { BrewMethod } from "./brewMethod";
import type { FlavorId } from "./knowledge";
import { TASTE_LOG_LIMIT } from "./storage";

/**
 * Two-axis cup check after Barista Hustle’s Coffee Compass (Perger): sour ↔ bitter is
 * extraction, weak ↔ strong is strength. Works without a refractometer.
 */
export type TasteBalance = "sour" | "balanced" | "bitter";
export type TasteStrength = "weak" | "right" | "strong";

export interface TasteEntry {
  at: string;
  /** Which roast / bag this cup came from (Brew attach key). */
  lot: string;
  lotLabel?: string;
  method: BrewMethod;
  technique?: string;
  balance: TasteBalance;
  strength: TasteStrength;
  stars?: number;
  note?: string;
  /** What the cup tasted like (max 3), from the shared flavour list. */
  flavors?: FlavorId[];
}

const KEY = "kaffe.taste.v1";

export function loadTastes(): TasteEntry[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as TasteEntry[]) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.lot && x.balance && x.strength) : [];
  } catch {
    return [];
  }
}

export function saveTaste(entry: TasteEntry): TasteEntry[] {
  const next = [entry, ...loadTastes()].slice(0, TASTE_LOG_LIMIT);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
  return next;
}

export function tastesForLot(lot: string, items = loadTastes()): TasteEntry[] {
  return items.filter((x) => x.lot === lot);
}
