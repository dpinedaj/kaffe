import { parseKpro } from "../../shared/lib/kpro";
import type { RoastIntent } from "../../shared/lib/roastIntent";
import { hasCurve, type RoastDevelopment, type SavedProfile } from "../../shared/lib/storage";

/**
 * Roast log · dial-in: the roasts of one lot, how each developed in the cup (your verdict), and the level for the next
 * roast. Kaffe heuristic (docs/ROAST-MODEL.md, "Roast log dial-in"): under-developed raises the Kaffelogic level by
 * LEVEL_STEP, over-developed lowers it, right keeps it; an opposite verdict on the other side of the last roast
 * brackets the move to the midpoint, the same narrowing Brew's grind dial-in uses.
 */

/** Level change for one verdict: about 0.65 °C of drop on the Nordic 205–218 °C table (~2.2 °C per level). */
export const LEVEL_STEP = 0.3;
export const LEVEL_MIN = 0.1;
export const LEVEL_MAX = 5.9;
/** How many roasts the card shows. */
export const LOG_SIZE = 5;

export interface LotRoast {
  item: SavedProfile;
  /** The level written in the roast's .kpro (recommended_level), when it can be read. */
  level?: number;
  development?: RoastDevelopment;
}

export type NextRoast =
  | { kind: "keep"; level: number }
  | { kind: "up" | "down"; from: number; level: number; bracketed: boolean };

const round1 = (n: number) => Math.round(n * 10) / 10;
const clampLevel = (n: number) => Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, round1(n)));

export function savedLevel(item: SavedProfile): number | undefined {
  try {
    const n = parseFloat(parseKpro(item.kproText, `${item.name || "roast"}.kpro`).raw.recommended_level ?? "");
    return Number.isFinite(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

/** Same lot: the green lot when either side has one, else the same origin, variety and process. */
function sameLot(item: SavedProfile, intent: RoastIntent, lotId: string | undefined): boolean {
  if (lotId || item.lotId) return item.lotId === lotId;
  const i = item.intent;
  return !!i && i.originId === intent.originId && i.varietyId === intent.varietyId && i.process === intent.process;
}

/** How many roasts the lot has (the card's big number). */
export function lotCount(items: readonly SavedProfile[], intent: RoastIntent, lotId?: string): number {
  return items.filter((it) => hasCurve(it) && sameLot(it, intent, lotId)).length;
}

/** The newest `size` (the card shows LOG_SIZE) roasts of this lot, oldest first. */
export function lotRoasts(items: readonly SavedProfile[], intent: RoastIntent, lotId?: string, size = LOG_SIZE): LotRoast[] {
  return items
    .filter((it) => hasCurve(it) && sameLot(it, intent, lotId))
    .sort((a, b) => (a.roastedOn ?? a.createdAt).localeCompare(b.roastedOn ?? b.createdAt) || a.createdAt.localeCompare(b.createdAt))
    .slice(-size)
    .map((item) => ({ item, level: savedLevel(item), development: item.development }));
}

/** The level for the next roast from the judged roasts (oldest first), or undefined before the first verdict. */
export function nextRoast(roasts: readonly LotRoast[]): NextRoast | undefined {
  const judged = roasts.filter((r): r is LotRoast & { level: number; development: RoastDevelopment } => r.level != null && !!r.development);
  const last = judged[judged.length - 1];
  if (!last) return undefined;
  if (last.development === "right") return { kind: "keep", level: last.level };
  const up = last.development === "under";
  // The newest roast judged the other way, on the far side: the answer lies between the two.
  const other = [...judged].reverse().find((r) => r.development === (up ? "over" : "under") && (up ? r.level > last.level : r.level < last.level));
  let level: number;
  let bracketed = false;
  if (other) {
    bracketed = true;
    level = clampLevel((last.level + other.level) / 2);
    // Never land back on either end: at least one 0.1 step from the last roast, and short of the other.
    if (level === round1(last.level)) level = clampLevel(last.level + (up ? 0.1 : -0.1));
    if (level === round1(other.level)) return { kind: "keep", level: round1(last.level) };
  } else {
    level = clampLevel(last.level + (up ? LEVEL_STEP : -LEVEL_STEP));
  }
  if (level === round1(last.level)) return { kind: "keep", level };
  return { kind: up ? "up" : "down", from: round1(last.level), level, bracketed };
}

/** The plan with the suggested level locked in (auto level off). */
export function applyNextRoast(intent: RoastIntent, next: NextRoast): RoastIntent {
  return { ...intent, autoLevel: false, level: next.level };
}
