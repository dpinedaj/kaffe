import { migrateProfile, type SavedProfile } from "../../shared/lib/storage";
import { sanitizeLot, type GreenLot } from "./green";
import { sanitizeCupping, type CuppingEntry } from "./cupping";

/** Library backup file: roasts (with colour readings), green-coffee lots and cuppings. */
export interface LibraryBundle {
  kaffe: "library";
  version: 2;
  library: SavedProfile[];
  green: GreenLot[];
  cuppings: CuppingEntry[];
}

export function buildBundle(library: SavedProfile[], green: GreenLot[], cuppings: CuppingEntry[]): LibraryBundle {
  return { kaffe: "library", version: 2, library, green, cuppings };
}

export interface ParsedBundle {
  library: SavedProfile[];
  green: GreenLot[];
  cuppings: CuppingEntry[];
}

/** Accepts the current bundle and the older export (a bare array of roasts). Throws on anything else. */
export function parseBundle(text: string): ParsedBundle {
  const raw = JSON.parse(text) as unknown;
  const roasts = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? (raw as Record<string, unknown>).library : null;
  if (!Array.isArray(roasts)) throw new Error("Not a Kaffe library file");
  const obj = (Array.isArray(raw) ? {} : raw) as Record<string, unknown>;
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  return {
    library: roasts
      .filter((p): p is SavedProfile => !!p && typeof p === "object" && typeof (p as SavedProfile).id === "string")
      .map(migrateProfile),
    green: list(obj.green).map(sanitizeLot).filter((l): l is GreenLot => l !== null),
    cuppings: list(obj.cuppings).map(sanitizeCupping).filter((c): c is CuppingEntry => c !== null),
  };
}

/** Merge by id: imported items replace local ones with the same id, the rest are kept. */
export function mergeById<T extends { id: string }>(local: T[], incoming: T[]): T[] {
  const ids = new Set(incoming.map((x) => x.id));
  return [...incoming, ...local.filter((x) => !ids.has(x.id))];
}
