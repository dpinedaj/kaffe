import type { SavedProfile } from "./storage";

/**
 * Roast colour readings logged per roast, kept in a shape that can later calibrate the roast model:
 * every reading carries its scale, value and date; the roast carries profile, level and the measured
 * first crack / drop when known.
 *
 * Agtron (SCAA/Agtron M-Basic scale, 0 to 100 for ground coffee): lower = darker. Whole-bean readings
 * run higher than ground on the same coffee (the surface is less developed than the core), so the two
 * are stored as separate scales and never mixed.
 */
export type ColorScale = "agtron-ground" | "agtron-whole";

export const COLOR_SCALES: ColorScale[] = ["agtron-ground", "agtron-whole"];

export interface ColorReading {
  id: string;
  scale: ColorScale;
  value: number;
  /** YYYY-MM-DD the reading was taken. */
  measuredOn: string;
  note?: string;
}

/** Measured roast facts that help interpret a colour reading (all optional). */
export interface RoastMeasured {
  fcTempC?: number;
  dropTempC?: number;
  fcS?: number;
  dropS?: number;
}

export const COLOR_MIN = 0;
export const COLOR_MAX = 150;

export function isValidReading(x: unknown): x is ColorReading {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    (r.scale === "agtron-ground" || r.scale === "agtron-whole") &&
    typeof r.value === "number" &&
    Number.isFinite(r.value) &&
    r.value >= COLOR_MIN &&
    r.value <= COLOR_MAX &&
    typeof r.measuredOn === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.measuredOn) &&
    (r.note === undefined || typeof r.note === "string")
  );
}

/** Keep valid readings only (a hand-edited or imported file may carry junk). */
export function sanitizeReadings(x: unknown): ColorReading[] {
  return Array.isArray(x) ? x.filter(isValidReading) : [];
}

export function sanitizeMeasured(x: unknown): RoastMeasured | undefined {
  if (!x || typeof x !== "object") return undefined;
  const out: RoastMeasured = {};
  for (const k of ["fcTempC", "dropTempC", "fcS", "dropS"] as const) {
    const v = (x as Record<string, unknown>)[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

export function makeReading(
  scale: ColorScale,
  value: number,
  measuredOn: string,
  note?: string,
): ColorReading | null {
  const r: ColorReading = {
    id: crypto.randomUUID(),
    scale,
    value: Math.round(value * 10) / 10,
    measuredOn,
    ...(note?.trim() ? { note: note.trim() } : {}),
  };
  return isValidReading(r) ? r : null;
}

export interface ColorCalibrationRow {
  roastId: string;
  profile: string;
  originId: string;
  varietyId: string;
  process: string;
  /** Roast level the profile was designed for (Kaffelogic 1 to 4 scale). */
  level: number;
  roastedOn: string;
  scale: ColorScale;
  value: number;
  measuredOn: string;
  fcTempC: number | null;
  dropTempC: number | null;
  fcS: number | null;
  dropS: number | null;
  note: string;
}

/** One flat row per reading across the library, for later model calibration. */
export function colorCalibrationRows(library: SavedProfile[]): ColorCalibrationRow[] {
  return library.flatMap((p) =>
    (p.colors ?? []).map((c) => ({
      roastId: p.id,
      profile: p.curveName,
      originId: p.intent?.originId ?? "",
      varietyId: p.intent?.varietyId ?? "",
      process: p.intent?.process ?? "",
      level: p.intent?.level ?? 0,
      roastedOn: p.roastedOn ?? "",
      scale: c.scale,
      value: c.value,
      measuredOn: c.measuredOn,
      fcTempC: p.measured?.fcTempC ?? null,
      dropTempC: p.measured?.dropTempC ?? null,
      fcS: p.measured?.fcS ?? null,
      dropS: p.measured?.dropS ?? null,
      note: c.note ?? "",
    })),
  );
}

export function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

export function colorCalibrationCsv(library: SavedProfile[]): string {
  const rows = colorCalibrationRows(library);
  return toCsv(
    ["roast_id", "profile", "origin", "variety", "process", "level", "roasted_on", "scale", "value", "measured_on", "fc_temp_c", "drop_temp_c", "fc_s", "drop_s", "note"],
    rows.map((r) => [r.roastId, r.profile, r.originId, r.varietyId, r.process, r.level, r.roastedOn, r.scale, r.value, r.measuredOn, r.fcTempC, r.dropTempC, r.fcS, r.dropS, r.note]),
  );
}
