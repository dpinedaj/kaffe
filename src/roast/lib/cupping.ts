import { stampEdits, storedList } from "../../shared/lib/editTime";
import { toCsv } from "../../shared/lib/roastColor";

/**
 * Cupping forms in the shape of the SCA Coffee Value Assessment (CVA, 2024): a descriptive form
 * (intensity per attribute, 0 to 15, plus check-all-that-apply descriptors) and an affective form
 * (9-point hedonic ratings per attribute and overall). See docs/CUPPING.md for sources and what is
 * not verified. Kaffe shows the raw ratings and their sum; it does not compute SCA's affective score.
 */
export type CuppingKind = "descriptive" | "affective";

export const DESCRIPTIVE_ATTRS = ["fragrance", "aroma", "flavor", "aftertaste", "acidity", "sweetness", "mouthfeel"] as const;
export const AFFECTIVE_ATTRS = [...DESCRIPTIVE_ATTRS, "overall"] as const;
export type CuppingAttr = (typeof AFFECTIVE_ATTRS)[number];

export const INTENSITY_MAX = 15;
export const HEDONIC_MIN = 1;
export const HEDONIC_MAX = 9;
export const MAX_CUPS = 5;

/** Top-level categories of the SCA/WCR Coffee Taster's Flavor Wheel, used as CATA descriptors. */
export const CATA_DESCRIPTORS = [
  "fruity",
  "floral",
  "sweet",
  "nutty-cocoa",
  "spices",
  "roasted",
  "green-vegetative",
  "sour-fermented",
  "other",
] as const;
export type CataDescriptor = (typeof CATA_DESCRIPTORS)[number];

export interface CuppingEntry {
  id: string;
  /** SavedProfile.id of the roast this cupping belongs to. */
  roastId: string;
  /** YYYY-MM-DD */
  cuppedOn: string;
  kind: CuppingKind;
  ratings: Partial<Record<CuppingAttr, number>>;
  descriptors?: CataDescriptor[];
  /** Affective form: cups with a taint or fault. */
  nonUniform?: number;
  defective?: number;
  note?: string;
  /** ISO time of the last edit; absent until the first one. */
  updatedAt?: string;
}

const KEY = "kaffe.cupping.v1";

export function attrsFor(kind: CuppingKind): readonly CuppingAttr[] {
  return kind === "descriptive" ? DESCRIPTIVE_ATTRS : AFFECTIVE_ATTRS;
}

export function ratingRange(kind: CuppingKind): [number, number] {
  return kind === "descriptive" ? [0, INTENSITY_MAX] : [HEDONIC_MIN, HEDONIC_MAX];
}

export function sanitizeCupping(x: unknown): CuppingEntry | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.roastId !== "string") return null;
  if (r.kind !== "descriptive" && r.kind !== "affective") return null;
  if (typeof r.cuppedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.cuppedOn)) return null;
  const kind: CuppingKind = r.kind;
  const [lo, hi] = ratingRange(kind);
  const ratings: CuppingEntry["ratings"] = {};
  const src = r.ratings && typeof r.ratings === "object" ? (r.ratings as Record<string, unknown>) : {};
  for (const a of attrsFor(kind)) {
    const v = src[a];
    if (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi) ratings[a] = v;
  }
  const entry: CuppingEntry = { id: r.id, roastId: r.roastId, cuppedOn: r.cuppedOn, kind, ratings };
  if (Array.isArray(r.descriptors)) {
    const d = r.descriptors.filter((x): x is CataDescriptor => (CATA_DESCRIPTORS as readonly unknown[]).includes(x));
    if (d.length) entry.descriptors = d;
  }
  for (const k of ["nonUniform", "defective"] as const) {
    const v = r[k];
    if (kind === "affective" && typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_CUPS) entry[k] = v;
  }
  if (typeof r.note === "string" && r.note.trim()) entry.note = r.note.trim();
  if (typeof r.updatedAt === "string") entry.updatedAt = r.updatedAt;
  return entry;
}

export function loadCuppings(): CuppingEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.map(sanitizeCupping).filter((c): c is CuppingEntry => c !== null) : [];
  } catch {
    return [];
  }
}

export function saveCuppings(items: CuppingEntry[]): CuppingEntry[] {
  const next = stampEdits(storedList(KEY), items, sanitizeCupping);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
  return next;
}

/** Sum of the entered ratings (raw; not an SCA score). */
export function ratingSum(entry: CuppingEntry): number {
  return Object.values(entry.ratings).reduce<number>((s, v) => s + (v ?? 0), 0);
}

export function cuppingsCsv(items: CuppingEntry[], roastName: (roastId: string) => string): string {
  const header = [
    "roast_id",
    "roast",
    "cupped_on",
    "form",
    ...AFFECTIVE_ATTRS,
    "rating_sum",
    "non_uniform_cups",
    "defective_cups",
    "descriptors",
    "note",
  ];
  return toCsv(
    header,
    items.map((c) => [
      c.roastId,
      roastName(c.roastId),
      c.cuppedOn,
      c.kind,
      ...AFFECTIVE_ATTRS.map((a) => c.ratings[a] ?? ""),
      ratingSum(c),
      c.nonUniform ?? "",
      c.defective ?? "",
      (c.descriptors ?? []).join(";"),
      c.note ?? "",
    ]),
  );
}
