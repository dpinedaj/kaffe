import { stampEdits } from "./editTime";
import { defaultIntent, type RoastIntent } from "./roastIntent";
import { parseKpro, type KproProfile } from "./kpro";
import { sanitizeMeasured, sanitizeReadings, type ColorReading, type RoastMeasured } from "./roastColor";

export interface SavedProfile {
  id: string;
  name: string;
  favorite: boolean;
  createdAt: string;
  /** ISO time of the last edit (a recorded roast alone is not one); absent until the first. */
  updatedAt?: string;
  kproText: string;
  intent: RoastIntent;
  curveName: string;
  /** Roast day (YYYY-MM-DD). Brew counts rest days from it. */
  roastedOn?: string;
  /** Free tasting / roast notes. */
  notes?: string;
  /** Roast colour readings (Agtron ground / whole), newest last. Absent on older entries. */
  colors?: ColorReading[];
  /** Measured first crack / drop, when known, to interpret colour readings. */
  measured?: RoastMeasured;
  /** Green-coffee lot this roast was made from, and the batch weight taken from it (g). */
  lotId?: string;
  batchG?: number;
  /** Roasts run from the Live screen with this profile (newest last, capped). */
  roasts?: RoastRecord[];
  /** How this roast developed in the cup, as you judged it: the Roast log's dial-in reads it. */
  development?: RoastDevelopment;
}

export type RoastDevelopment = "under" | "right" | "over";
const DEVELOPMENTS: readonly RoastDevelopment[] = ["under", "right", "over"];

/** What the Live screen stored about one roast: your first-crack mark (mic alert or button), not audio. */
export interface RoastRecord {
  /** Live session id; the same roast is updated when its log is imported. */
  id: string;
  /** ISO time of Start. */
  at: string;
  /** First crack as you marked it, roast seconds. */
  fcS?: number;
  fcSource?: "mic" | "manual";
  /** Colour change as you marked it, roast seconds. */
  ccS?: number;
  /** Roast time at Done, seconds. */
  endS?: number;
  /** Development time ratio at Done (from your mark). */
  dtr?: number;
  /** Imported log: file name and its own marked first crack. */
  logName?: string;
  logFcS?: number;
}

export const MAX_ROAST_RECORDS = 20;

/** How many items of each kept list a merge leaves on this device (newest first).
 * One place so the backup merge and the brew/roast save paths cap alike,
 * without copying the numbers. */
export const TASTE_LOG_LIMIT = 120; // kaffe.taste.v1 — newest taste notes kept
export const EXTRACT_HISTORY_LIMIT = 24; // kaffe.extract.v1 — newest extract readings kept
export const JOURNAL_PER_COFFEE = 20; // kaffe.journal.v1 — newest entries per coffee kept
export const MAX_SESSIONS = 30; // kaffe.listenSessions — newest listening sessions kept

/** Add or replace a roast record (by id) on a library item, keeping the newest MAX_ROAST_RECORDS. */
export function withRoastRecord(item: SavedProfile, rec: RoastRecord): SavedProfile {
  const rest = (item.roasts ?? []).filter((r) => r.id !== rec.id);
  const prev = (item.roasts ?? []).find((r) => r.id === rec.id);
  return { ...item, roasts: [...rest, { ...prev, ...rec }].slice(-MAX_ROAST_RECORDS) };
}

/**
 * Bring an entry read from storage or an import up to the current shape without losing data:
 * every existing field is kept; only the newer optional fields are validated when present.
 */
export function migrateProfile(item: SavedProfile): SavedProfile {
  const out: SavedProfile = { ...item };
  if ("colors" in out) out.colors = sanitizeReadings(out.colors);
  if ("measured" in out) {
    const m = sanitizeMeasured(out.measured);
    if (m) out.measured = m;
    else delete out.measured;
  }
  if (out.batchG !== undefined && !(typeof out.batchG === "number" && out.batchG > 0)) delete out.batchG;
  if (out.lotId !== undefined && typeof out.lotId !== "string") delete out.lotId;
  if (out.development !== undefined && !DEVELOPMENTS.includes(out.development)) delete out.development;
  return out;
}

/** Whole days from a YYYY-MM-DD roast date to today (local time). */
export function daysSinceRoast(roastedOn: string | undefined, now = new Date()): number | undefined {
  if (!roastedOn || !/^\d{4}-\d{2}-\d{2}$/.test(roastedOn)) return undefined;
  const [y, m, d] = roastedOn.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - start.getTime()) / 86_400_000);
  return days >= 0 ? days : undefined;
}

/** The YYYY-MM-DD roast day that is `days` whole days before today (local time). */
export function roastDateFor(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Math.max(0, Math.round(days)));
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${String(d.getDate()).padStart(2, "0")}`;
}

const KEY = "kaffe.library.v1";

/** Site data blocked: the library is kept here for this visit. A full disk still throws, so no save looks done. */
let session: SavedProfile[] | null = null;

export function loadLibrary(): SavedProfile[] {
  if (session) return [...session];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedProfile[];
    return Array.isArray(parsed)
      ? parsed.filter((p) => p && typeof p === "object" && typeof p.id === "string").map(migrateProfile)
      : [];
  } catch {
    return [];
  }
}

export function saveLibrary(list: SavedProfile[]): SavedProfile[] {
  const items = stampEdits(loadLibrary(), list, (p) => migrateProfile(p as SavedProfile), ["roasts"]);
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
    session = null;
  } catch (e) {
    if ((e as Error)?.name !== "SecurityError") throw e;
    session = [...items];
  }
  return items;
}

export function upsertProfile(item: SavedProfile): SavedProfile[] {
  const items = loadLibrary();
  const idx = items.findIndex((p) => p.id === item.id);
  if (idx >= 0) items[idx] = item;
  else items.unshift(item);
  return saveLibrary(items);
}

export function removeProfile(id: string): SavedProfile[] {
  const items = loadLibrary().filter((p) => p.id !== id);
  return saveLibrary(items);
}

export function newSavedId(): string {
  return crypto.randomUUID();
}

export function savedFromGenerated(
  kproText: string,
  intent: RoastIntent,
  curveName: string,
  profile: KproProfile,
  existingId?: string,
): SavedProfile {
  return {
    id: existingId ?? newSavedId(),
    name: profile.name,
    favorite: false,
    createdAt: new Date().toISOString(),
    kproText,
    intent,
    curveName,
  };
}

/**
 * Re-saving a roast from Studio: take the regenerated curve (name, kpro, intent, curve name) and keep every
 * field the user entered on the existing entry (notes, roast date, favorite, colours, measured, lot, batch, roasts).
 * A roasted entry whose curve did not change also keeps its names, which the user may have changed.
 */
export function mergeResave(fresh: SavedProfile, prior: SavedProfile | undefined): SavedProfile {
  if (!prior) return fresh;
  const keepNames = !!prior.roasts?.length && curveKey(prior.kproText) === curveKey(fresh.kproText);
  return {
    ...prior,
    name: keepNames ? prior.name : fresh.name,
    kproText: fresh.kproText,
    intent: fresh.intent,
    curveName: keepNames ? prior.curveName : fresh.curveName,
  };
}

/** The entry a save from Studio belongs to: the one already linked, else the one a roast of this curve created. */
export function priorEntry(items: SavedProfile[], savedId: string | undefined, kproText: string): SavedProfile | undefined {
  return (
    items.find((it) => it.id === savedId) ??
    items.find((it) => !!it.roasts?.length && curveKey(it.kproText) === curveKey(kproText))
  );
}

/** Restore bean settings and the exact saved curve so Generate can edit or fork it. */
export function intentFromSaved(item: SavedProfile): RoastIntent {
  const fallback = defaultIntent();
  const intent: RoastIntent = {
    ...fallback,
    ...item.intent,
    originId: item.intent?.originId || fallback.originId,
    varietyId: item.intent?.varietyId || fallback.varietyId,
    flavors: item.intent?.flavors ?? [],
  };
  try {
    const profile = parseKpro(item.kproText, `${item.name}.kpro`);
    if (profile.roast.anchors.length >= 3) {
      intent.manualAnchors = profile.roast.anchors.map((p) => ({ t: p.t, v: p.v }));
    }
  } catch {
    /* keep whatever anchors were stored on the intent */
  }
  return intent;
}

/** A roast finished with no profile is kept without a curve: it cannot be opened, roasted, compared or brewed from. */
export function hasCurve(item: Pick<SavedProfile, "kproText">): boolean {
  return item.kproText.trim() !== "";
}

/** The profile chosen when a roast started. */
export interface RoastEntry {
  kproText: string;
  curveName: string;
  intent?: RoastIntent;
}

/** Where a finished roast belongs: its Library item, else the profile it followed; neither means no profile. */
export interface RoastSource {
  libraryId?: string;
  entry: RoastEntry | null;
}

/** The curve without the time it was generated, which changes every time the same plan is generated. */
function curveKey(kproText: string): string {
  return kproText.replace(/^profile_modified:.*\r?\n?/m, "");
}

/** File a finished roast: on its Library item, on the entry with the same curve, else as a new entry. */
export function storeRoastRecord(
  items: SavedProfile[],
  record: RoastRecord,
  { libraryId, entry }: RoastSource,
  noProfileName: string,
): { items: SavedProfile[]; id: string } {
  const found =
    items.find((it) => it.id === libraryId) ??
    (entry ? items.find((it) => curveKey(it.kproText) === curveKey(entry.kproText)) : undefined);
  if (found) return { items: items.map((it) => (it === found ? withRoastRecord(it, record) : it)), id: found.id };

  const curveName = entry?.curveName || noProfileName;
  let name = curveName;
  if (entry) {
    try {
      name = parseKpro(entry.kproText, `${curveName}.kpro`).name;
    } catch {
      /* keep the curve name */
    }
  }
  const item: SavedProfile = {
    id: newSavedId(),
    name,
    favorite: false,
    createdAt: record.at,
    kproText: entry?.kproText ?? "",
    intent: entry?.intent ?? defaultIntent(),
    curveName,
    roasts: [record],
  };
  return { items: [item, ...items], id: item.id };
}
