import { FLAVORS, ORIGINS, VARIETIES, type FlavorId, type ProcessId, type RoastStyleId } from "../../shared/lib/knowledge";
import type { TasteEntry } from "../../shared/lib/tasteLog";
import type { BrewBag, BrewMethod, TechniqueMode } from "./brewCatalogue";

/** What the cook last used with a coffee, restored when it is picked (the user can change it). */
export interface CoffeeLast {
  method: BrewMethod;
  /** A My-recipes id, when one was selected. */
  mineId?: string;
  /** A built-in technique id, when one was selected. */
  technique?: string;
  grinderId?: string;
  grinderOffset?: number;
}

/** A bag the user keeps in "My coffees". Its taste and journal entries attach to `lotOf(id)`. */
export interface Coffee {
  id: string;
  name: string;
  bag: BrewBag;
  createdAt: string;
  archived?: boolean;
  last?: CoffeeLast;
  /** This coffee's own Tuned / Everyday choice; when unset the global preference applies. */
  techniqueMode?: TechniqueMode;
}

const KEY = "kaffe.coffees.v1";
const STYLES: RoastStyleId[] = ["light", "medium", "dark"];
const PROCESSES: ProcessId[] = ["washed", "natural", "honey", "anaerobic", "other"];

/** The lot id that taste and journal entries use for this coffee. */
export function lotOf(id: string): string {
  return `coffee:${id}`;
}

export function newCoffeeId(): string {
  return crypto.randomUUID();
}

function cleanBag(raw: unknown): BrewBag | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Partial<BrewBag>;
  const flavorIds = new Set(FLAVORS.map((f) => f.id));
  const originIds = new Set(ORIGINS.map((o) => o.id));
  const varietyIds = new Set(VARIETIES.map((v) => v.id));
  const roastStyle = STYLES.includes(b.roastStyle as RoastStyleId) ? (b.roastStyle as RoastStyleId) : "medium";
  const process = PROCESSES.includes(b.process as ProcessId) ? (b.process as ProcessId) : "washed";
  const out: BrewBag = {
    roastStyle,
    process,
    flavors: Array.isArray(b.flavors) ? (b.flavors.filter((f) => flavorIds.has(f as FlavorId)) as FlavorId[]) : [],
  };
  if (typeof b.farmAltitudeM === "number" && Number.isFinite(b.farmAltitudeM)) out.farmAltitudeM = b.farmAltitudeM;
  if (typeof b.originId === "string" && originIds.has(b.originId)) out.originId = b.originId;
  if (typeof b.varietyId === "string" && varietyIds.has(b.varietyId)) out.varietyId = b.varietyId;
  if (typeof b.roastedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.roastedOn)) out.roastedOn = b.roastedOn;
  return out;
}

export function normalizeCoffee(raw: unknown): Coffee | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<Coffee>;
  if (typeof c.id !== "string" || !c.id) return null;
  const bag = cleanBag(c.bag);
  if (!bag) return null;
  const out: Coffee = {
    id: c.id,
    name: typeof c.name === "string" ? c.name.slice(0, 80) : "",
    bag,
    createdAt: typeof c.createdAt === "string" ? c.createdAt : new Date(0).toISOString(),
  };
  if (c.archived) out.archived = true;
  if (c.techniqueMode === "tuned" || c.techniqueMode === "everyday") out.techniqueMode = c.techniqueMode;
  const l = c.last;
  if (l && typeof l === "object" && typeof l.method === "string") {
    out.last = { method: l.method };
    if (typeof l.mineId === "string") out.last.mineId = l.mineId;
    if (typeof l.technique === "string") out.last.technique = l.technique;
    if (typeof l.grinderId === "string") out.last.grinderId = l.grinderId;
    if (typeof l.grinderOffset === "number" && Number.isFinite(l.grinderOffset)) out.last.grinderOffset = l.grinderOffset;
  }
  return out;
}

export function loadCoffees(): Coffee[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.map(normalizeCoffee).filter((c): c is Coffee => c != null) : [];
  } catch {
    return [];
  }
}

export function saveCoffees(items: Coffee[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* quota / private mode */
  }
}

/** Insert or replace by id (new coffees go first). */
export function upsertCoffee(item: Coffee, items = loadCoffees()): Coffee[] {
  const idx = items.findIndex((c) => c.id === item.id);
  const next = items.slice();
  if (idx >= 0) next[idx] = item;
  else next.unshift(item);
  saveCoffees(next);
  return next;
}

export function removeCoffee(id: string, items = loadCoffees()): Coffee[] {
  const next = items.filter((c) => c.id !== id);
  saveCoffees(next);
  return next;
}

export function setCoffeeArchived(id: string, archived: boolean, items = loadCoffees()): Coffee[] {
  const next = items.map((c) => (c.id === id ? { ...c, archived: archived || undefined } : c));
  saveCoffees(next);
  return next;
}

/** The most recent cup tasted with this lot, or undefined when there is none. */
export function lastTasteFor(lot: string, tastes: TasteEntry[]): TasteEntry | undefined {
  let best: TasteEntry | undefined;
  for (const x of tastes) {
    if (x.lot !== lot) continue;
    if (!best || Date.parse(x.at) > Date.parse(best.at)) best = x;
  }
  return best;
}

/** Add imported coffees whose ids are not already present. Returns the merged list and how many were new. */
export function mergeCoffees(existing: Coffee[], incoming: unknown): { items: Coffee[]; added: number } {
  const have = new Set(existing.map((c) => c.id));
  const fresh = (Array.isArray(incoming) ? incoming : [])
    .map(normalizeCoffee)
    .filter((c): c is Coffee => c != null && !have.has(c.id));
  return { items: [...fresh, ...existing], added: fresh.length };
}
