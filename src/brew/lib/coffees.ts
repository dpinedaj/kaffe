import { stampEdits, storedList } from "../../shared/lib/editTime";
import { FLAVORS, ORIGINS, VARIETIES, type FlavorId, type ProcessId, type RoastStyleId } from "../../shared/lib/knowledge";
import type { RoastToBag } from "../../shared/lib/roastToBag";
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
  /** Offsets saved up to 1.9 for grinders this coffee was brewed on before `grinderId`. */
  otherOffsets?: Record<string, number>;
}

/** The offset saved up to 1.9 that a coffee carries for this grinder, last used or not. */
export function offsetOf(last: CoffeeLast | undefined, grinderId: string | undefined): number | undefined {
  if (!last || !grinderId) return undefined;
  return last.grinderId === grinderId ? last.grinderOffset : last.otherOffsets?.[grinderId];
}

/** The offset fields of a coffee's `last` once it is brewed on `grinderId`: no grinder's offset is dropped. */
export function offsetsFor(last: CoffeeLast | undefined, grinderId: string | undefined): Pick<CoffeeLast, "grinderOffset" | "otherOffsets"> {
  const others = { ...last?.otherOffsets };
  if (last?.grinderId && last.grinderOffset !== undefined) others[last.grinderId] = last.grinderOffset;
  const grinderOffset = offsetOf(last, grinderId);
  if (grinderId) delete others[grinderId];
  return { grinderOffset, ...(Object.keys(others).length ? { otherOffsets: others } : {}) };
}

/** A bag the user keeps in "My coffees". Its taste and journal entries attach to `lotOf(id)`. */
export interface Coffee {
  id: string;
  name: string;
  bag: BrewBag;
  createdAt: string;
  /** ISO time of the last edit; absent until the first one. A merge keeps the later edit. */
  updatedAt?: string;
  archived?: boolean;
  last?: CoffeeLast;
  /** This coffee's own Tuned / Everyday choice; when unset the global preference applies. */
  techniqueMode?: TechniqueMode;
  /** The roast (id) this coffee came from, when it was added from a roast. */
  fromRoast?: string;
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
  if (typeof c.updatedAt === "string") out.updatedAt = c.updatedAt;
  if (c.archived) out.archived = true;
  if (typeof c.fromRoast === "string" && c.fromRoast) out.fromRoast = c.fromRoast;
  if (c.techniqueMode === "tuned" || c.techniqueMode === "everyday") out.techniqueMode = c.techniqueMode;
  const l = c.last;
  if (l && typeof l === "object" && typeof l.method === "string") {
    out.last = { method: l.method };
    if (typeof l.mineId === "string") out.last.mineId = l.mineId;
    if (typeof l.technique === "string") out.last.technique = l.technique;
    if (typeof l.grinderId === "string") out.last.grinderId = l.grinderId;
    if (typeof l.grinderOffset === "number" && Number.isFinite(l.grinderOffset)) out.last.grinderOffset = l.grinderOffset;
    const others = Object.entries(l.otherOffsets && typeof l.otherOffsets === "object" ? l.otherOffsets : {}).filter(([, n]) => Number.isFinite(n));
    if (others.length) out.last.otherOffsets = Object.fromEntries(others);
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

export function saveCoffees(items: Coffee[]): Coffee[] {
  const next = stampEdits(storedList(KEY), items, normalizeCoffee);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
  return next;
}

/** Insert or replace by id (new coffees go first). */
export function upsertCoffee(item: Coffee, items = loadCoffees()): Coffee[] {
  const idx = items.findIndex((c) => c.id === item.id);
  const next = items.slice();
  if (idx >= 0) next[idx] = item;
  else next.unshift(item);
  return saveCoffees(next);
}

export function removeCoffee(id: string, items = loadCoffees()): Coffee[] {
  const next = items.filter((c) => c.id !== id);
  saveCoffees(next);
  return next;
}

export function setCoffeeArchived(id: string, archived: boolean, items = loadCoffees()): Coffee[] {
  const next = items.map((c) => (c.id === id ? { ...c, archived: archived || undefined } : c));
  return saveCoffees(next);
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

function localDay(iso: string): string | undefined {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A valid bag from loose fields (unknown origin / variety ids dropped), for coffees that do not come from a roast record. */
export function bagFromFields(raw: Partial<BrewBag>): BrewBag {
  return cleanBag({ flavors: [], ...raw }) as BrewBag;
}

/**
 * When a library roast was roasted, as an ISO time: its roast day, else its newest Live roast record, else `now`.
 * Local noon for a bare day, so the calendar day survives any time zone.
 */
export function roastedAtFor(item: { roastedOn?: string; roasts?: { at: string }[] }, now = new Date()): string {
  if (item.roastedOn && /^\d{4}-\d{2}-\d{2}$/.test(item.roastedOn)) return `${item.roastedOn}T12:00:00`;
  const times = (item.roasts ?? []).map((r) => r.at).filter((at) => !Number.isNaN(new Date(at).getTime()));
  if (times.length) return times.reduce((a, b) => (new Date(b).getTime() > new Date(a).getTime() ? b : a));
  return now.toISOString();
}

/**
 * Add a roast as a coffee (an open bag). Pure: nothing is saved. Idempotent by roastId: when that roast is already
 * there it is returned as it is, only filling an empty name or roast date.
 */
export function addCoffeeFromRoast(
  input: RoastToBag,
  items = loadCoffees(),
): { items: Coffee[]; coffee: Coffee; existed: boolean } {
  const roastedOn = localDay(input.roastedAt);
  const idx = items.findIndex((c) => c.fromRoast === input.roastId);
  if (idx >= 0) {
    const old = items[idx];
    const name = old.name || input.name.slice(0, 80);
    const bag = !old.bag.roastedOn && roastedOn ? { ...old.bag, roastedOn } : old.bag;
    if (name === old.name && bag === old.bag) return { items, coffee: old, existed: true };
    const coffee = { ...old, name, bag };
    const next = items.slice();
    next[idx] = coffee;
    return { items: next, coffee, existed: true };
  }
  const bag = cleanBag({
    roastStyle: input.roastStyle,
    process: input.process,
    flavors: [],
    farmAltitudeM: input.altitudeM,
    originId: input.originId,
    varietyId: input.varietyId,
    roastedOn,
  }) as BrewBag;
  const coffee: Coffee = {
    id: newCoffeeId(),
    name: input.name.slice(0, 80),
    bag,
    createdAt: new Date().toISOString(),
    fromRoast: input.roastId,
  };
  return { items: [coffee, ...items], coffee, existed: false };
}

/** A live coffee with the same name and the same origin, variety, process and roast day, if there is one. */
export function findSameCoffee(items: Coffee[], name: string, bag: BrewBag): Coffee | undefined {
  const n = name.trim().toLowerCase();
  return items.find(
    (c) =>
      !c.archived &&
      c.name.trim().toLowerCase() === n &&
      c.bag.originId === bag.originId &&
      c.bag.varietyId === bag.varietyId &&
      c.bag.process === bag.process &&
      c.bag.roastedOn === bag.roastedOn,
  );
}
