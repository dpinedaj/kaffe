/**
 * Brewer capacity: the brewers that cannot hold a big cup of water (water + grounds), their preset sizes, and the
 * per-method choice kept on this device. The model (brewRecommend.ts) turns a size into a concentrate + bypass.
 */
import type { BrewMethod } from "../../shared/lib/brewMethod";

export interface BrewerSize {
  id: string;
  /** Model name, or a volume label for Switch (Hario numbers its models inconsistently). */
  name: string;
  /** Total fill the brewer holds, water + grounds (ml). */
  ml: number;
}

/**
 * Preset sizes by method. ml = what the brewer holds, water + grounds.
 * - AeroPress: Go 237 ml (8 oz), Original / Clear 295 ml (10 oz), XL 590 ml (20 oz): aeropress.com/pages/compare-aeropress.
 * - French press: Bodum Chambord 3-cup 350, 4-cup 500, 8-cup 1000, 12-cup 1500 ml (Bodum).
 * - Clever Dripper: Small 296 ml (10 oz), Large 500 ml (18 oz nominal, ~500 ml practical) (Clever / retailer specs).
 * - Hario Switch: by volume only, since model numbering differs between Hario listings: 200 and 360 ml (Hario practical capacity).
 * - Siphon: Hario Technica TCA-2 240, TCA-3 360, TCA-5 600 ml (Hario).
 */
export const BREWER_SIZES: Partial<Record<BrewMethod, BrewerSize[]>> = {
  aeropress: [
    { id: "go", name: "Go", ml: 237 },
    { id: "original", name: "Original", ml: 295 },
    { id: "xl", name: "XL", ml: 590 },
  ],
  frenchpress: [
    { id: "3cup", name: "3-cup", ml: 350 },
    { id: "4cup", name: "4-cup", ml: 500 },
    { id: "8cup", name: "8-cup", ml: 1000 },
    { id: "12cup", name: "12-cup", ml: 1500 },
  ],
  clever: [
    { id: "small", name: "Small", ml: 296 },
    { id: "large", name: "Large", ml: 500 },
  ],
  switch: [
    { id: "200", name: "200 ml", ml: 200 },
    { id: "360", name: "360 ml", ml: 360 },
  ],
  siphon: [
    { id: "tca2", name: "TCA-2", ml: 240 },
    { id: "tca3", name: "TCA-3", ml: 360 },
    { id: "tca5", name: "TCA-5", ml: 600 },
  ],
};

export const CAPACITY_METHODS = Object.keys(BREWER_SIZES) as BrewMethod[];

export function hasCapacity(method: BrewMethod): boolean {
  return method in BREWER_SIZES;
}

/** A user-typed size stays inside what a home brewer can be. */
export const CUSTOM_MIN_ML = 100;
export const CUSTOM_MAX_ML = 3000;

/** "preset id", "custom" (with ml) or "none" (no limit). */
export interface BrewerChoice {
  kind: "preset" | "custom" | "none";
  id?: string;
  ml?: number;
}

const NONE: BrewerChoice = { kind: "none" };

/** AeroPress starts at the Original; every other brewer starts with no limit until the user picks. */
export function defaultBrewerChoice(method: BrewMethod): BrewerChoice {
  if (method === "aeropress") return { kind: "preset", id: "original", ml: 295 };
  return NONE;
}

export function brewerKey(method: BrewMethod): string {
  return `kaffe.brew.brewer.${method}`;
}

export function clampCustomMl(ml: number): number {
  return Math.max(CUSTOM_MIN_ML, Math.min(CUSTOM_MAX_ML, Math.round(ml)));
}

/** The brewer capacity (ml) the model uses, or undefined for no limit. */
export function brewerMlOf(method: BrewMethod, choice: BrewerChoice): number | undefined {
  if (!hasCapacity(method) || choice.kind === "none") return undefined;
  if (choice.kind === "custom") return choice.ml != null && choice.ml > 0 ? clampCustomMl(choice.ml) : undefined;
  return BREWER_SIZES[method]?.find((s) => s.id === choice.id)?.ml;
}

function clean(method: BrewMethod, raw: unknown): BrewerChoice | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (r.kind === "none") return NONE;
  if (r.kind === "custom" && typeof r.ml === "number" && Number.isFinite(r.ml)) return { kind: "custom", ml: clampCustomMl(r.ml) };
  if (r.kind === "preset" && typeof r.id === "string") {
    const size = BREWER_SIZES[method]?.find((s) => s.id === r.id);
    if (size) return { kind: "preset", id: size.id, ml: size.ml };
  }
  return undefined;
}

export function loadBrewerChoice(method: BrewMethod): BrewerChoice {
  try {
    if (typeof localStorage === "undefined") return defaultBrewerChoice(method);
    const raw = localStorage.getItem(brewerKey(method));
    if (raw) return clean(method, JSON.parse(raw)) ?? defaultBrewerChoice(method);
  } catch {
    /* unreadable: fall back to the default */
  }
  return defaultBrewerChoice(method);
}

export function saveBrewerChoice(method: BrewMethod, choice: BrewerChoice): void {
  try {
    localStorage.setItem(brewerKey(method), JSON.stringify(choice));
  } catch {
    /* quota / private mode */
  }
}
