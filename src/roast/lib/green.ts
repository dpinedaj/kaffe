import { stampEdits, storedList } from "../../shared/lib/editTime";
import type { ProcessId } from "../../shared/lib/knowledge";
import { classifyDensity, type RoastIntent } from "../../shared/lib/roastIntent";

/** A bag of green coffee on the shelf. Stored on this device only. */
export interface GreenLot {
  id: string;
  name: string;
  originId: string;
  varietyId: string;
  process: ProcessId;
  altitudeM?: number;
  /** YYYY-MM-DD */
  purchasedOn?: string;
  boughtG?: number;
  leftG?: number;
  /** Measured moisture, % (green). */
  moisture?: number;
  /** Measured settled bulk density, g/L. */
  densityGL?: number;
  supplier?: string;
  note?: string;
  /** ISO time of the last edit; absent until the first one. */
  updatedAt?: string;
}

const KEY = "kaffe.green.v1";
const PROCESS_IDS: ProcessId[] = ["natural", "washed", "honey", "anaerobic", "other"];

function num(x: unknown): number | undefined {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : undefined;
}

function str(x: unknown): string | undefined {
  return typeof x === "string" && x.trim() ? x : undefined;
}

/** Validate one lot from storage or an import; returns null when it cannot be a lot. */
export function sanitizeLot(x: unknown): GreenLot | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  const lot: GreenLot = {
    id: r.id,
    name: r.name,
    originId: typeof r.originId === "string" ? r.originId : "",
    varietyId: typeof r.varietyId === "string" ? r.varietyId : "",
    process: PROCESS_IDS.includes(r.process as ProcessId) ? (r.process as ProcessId) : "washed",
  };
  const opt: Partial<GreenLot> = {
    altitudeM: num(r.altitudeM),
    purchasedOn: typeof r.purchasedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.purchasedOn) ? r.purchasedOn : undefined,
    boughtG: num(r.boughtG),
    leftG: num(r.leftG),
    moisture: num(r.moisture),
    densityGL: num(r.densityGL),
    supplier: str(r.supplier),
    note: str(r.note),
    updatedAt: str(r.updatedAt),
  };
  for (const [k, v] of Object.entries(opt)) if (v !== undefined) (lot as unknown as Record<string, unknown>)[k] = v;
  return lot;
}

export function loadLots(): GreenLot[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.map(sanitizeLot).filter((l): l is GreenLot => l !== null) : [];
  } catch {
    return [];
  }
}

export function saveLots(lots: GreenLot[]): GreenLot[] {
  const next = stampEdits(storedList(KEY), lots, sanitizeLot);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
  return next;
}

export function upsertLot(lots: GreenLot[], lot: GreenLot): GreenLot[] {
  const i = lots.findIndex((l) => l.id === lot.id);
  if (i < 0) return [lot, ...lots];
  const next = [...lots];
  next[i] = lot;
  return next;
}

/** Subtract a roasted batch from a lot's weight left; never below zero. */
export function deductBatch(lots: GreenLot[], lotId: string, batchG: number): GreenLot[] {
  if (!(batchG > 0)) return lots;
  return lots.map((l) =>
    l.id === lotId && l.leftG !== undefined ? { ...l, leftG: Math.max(0, Math.round((l.leftG - batchG) * 10) / 10) } : l,
  );
}

/** Studio intent prefilled from a lot (origin, variety, process, altitude, moisture, density). */
export function intentFromLot(lot: GreenLot, base: RoastIntent): RoastIntent {
  const next: RoastIntent = { ...base };
  if (lot.originId) next.originId = lot.originId;
  if (lot.varietyId) next.varietyId = lot.varietyId;
  next.process = lot.process;
  if (lot.altitudeM) next.altitudeM = lot.altitudeM;
  if (lot.moisture !== undefined) next.moisture = lot.moisture;
  if (lot.densityGL) {
    next.densityGL = lot.densityGL;
    next.autoDensity = false;
  }
  return next;
}

export function lotDensityClass(lot: GreenLot) {
  return lot.densityGL ? classifyDensity(lot.densityGL) : undefined;
}
