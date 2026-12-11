import { DEFAULT_BOTTLES, WATER_PRESETS, type MineralSource, type WaterPresetId } from "./waterRecipe";
import type { WaterId } from "./brewCatalogue";

/**
 * The kitchen's water, one choice shared by the Kitchen row and the water-recipe sheet: "Not sure", a soft or hard
 * tap, or a brew-water recipe (a preset, or custom GH / KH). Persisted on this device.
 */
export type WaterPick = "unknown" | "soft" | "hard" | WaterPresetId | "custom";

export interface WaterChoice {
  pick: WaterPick;
  /** Recipe target and mixing, kept even while a tap option is picked so the sheet reopens where it was left. */
  gh: number;
  kh: number;
  caShare: number;
  volumeL: number;
  source: MineralSource;
  hardG: number;
  bufG: number;
}

/** The order of the Kitchen picker. */
export const WATER_PICKS: WaterPick[] = ["unknown", "soft", "hard", ...WATER_PRESETS.map((p) => p.id), "custom"];

const TAPS: WaterPick[] = ["unknown", "soft", "hard"];
const KEY = "kaffe.brew.waterChoice";
/** Earlier versions stored the coarse choice only ("unknown" | "recipe" | "soft" | "hard"). */
const LEGACY_KEY = "kaffe.brew.water";

export function defaultWaterChoice(): WaterChoice {
  const rao = WATER_PRESETS.find((p) => p.id === "raoPerger")!;
  return {
    pick: "unknown",
    gh: rao.gh,
    kh: rao.kh,
    caShare: rao.caShare,
    volumeL: 1,
    source: "salts",
    hardG: DEFAULT_BOTTLES.hardnessGPerKg,
    bufG: DEFAULT_BOTTLES.bufferGPerKg,
  };
}

export const isRecipe = (pick: WaterPick): boolean => !TAPS.includes(pick);

/** What the recipe engine sees: any recipe is "recipe"; the tap options pass through as they were. No hardness threshold. */
export function queryWater(c: WaterChoice): WaterId {
  return isRecipe(c.pick) ? "recipe" : (c.pick as WaterId);
}

/** i18n key for the name of the choice. */
export function waterLabelKey(pick: WaterPick): string {
  return isRecipe(pick) ? `water.preset.${pick}` : `water.${pick}`;
}

/** Choose an option; a preset also loads its target and calcium share. */
export function withPick(c: WaterChoice, pick: WaterPick): WaterChoice {
  const p = WATER_PRESETS.find((x) => x.id === pick);
  return p ? { ...c, pick, gh: p.gh, kh: p.kh, caShare: p.caShare } : { ...c, pick };
}

const num = (v: unknown, d: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;

function clean(raw: unknown): WaterChoice | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<WaterChoice>;
  const d = defaultWaterChoice();
  if (!WATER_PICKS.includes(r.pick as WaterPick)) return null;
  return {
    pick: r.pick as WaterPick,
    gh: num(r.gh, d.gh, 0, 1000),
    kh: num(r.kh, d.kh, 0, 1000),
    caShare: num(r.caShare, d.caShare, 0, 1),
    volumeL: num(r.volumeL, d.volumeL, 0, 1000),
    source: r.source === "bottles" ? "bottles" : "salts",
    hardG: num(r.hardG, d.hardG, 1, 1000),
    bufG: num(r.bufG, d.bufG, 1, 1000),
  };
}

export function loadWaterChoice(): WaterChoice {
  try {
    if (typeof localStorage === "undefined") return defaultWaterChoice();
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const got = clean(JSON.parse(raw));
      if (got) return got;
    }
    const legacy = localStorage.getItem(LEGACY_KEY);
    // The old "brew recipe / SCA-like" option becomes the SCA preset.
    if (legacy === "soft" || legacy === "hard") return withPick(defaultWaterChoice(), legacy);
    if (legacy === "recipe") return withPick(defaultWaterChoice(), "sca");
  } catch {
    /* unreadable: fall through */
  }
  return defaultWaterChoice();
}

export function saveWaterChoice(c: WaterChoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* quota / private mode */
  }
}
