/** Brew catalogue: types, methods, techniques, bag/kitchen storage. Recommendation logic lives in brewRecommend.ts. */
import {
  classifyDensity,
  inferredDensityClass,
  resolveDensityGL,
  type DrinkPlan,
  type RoastIntent,
} from "../../shared/lib/roastIntent";
import { type Locale } from "../../i18n/translate";
import { techField } from "../../i18n/recipeCopy";
import type { TechniqueMode } from "../../shared/lib/brewStyle";
import {
  FLAVORS,
  ORIGINS,
  STYLES,
  VARIETIES,
  originById,
  varietyById,
  type BeanSize,
  type BrewId,
  type DensityClass,
  type FlavorId,
  type ProcessId,
  type RoastStyleId,
} from "../../shared/lib/knowledge";
import type { KproProfile } from "../../shared/lib/kpro";
import type { BrewMethod } from "../../shared/lib/brewMethod";
import { communityTechniques } from "./communityPacks";
export type { BrewMethod };


export type Grind = "coarse" | "medium-coarse" | "medium" | "medium-fine" | "fine";
/** Hario Switch valve pattern. Closed = immersion; open = percolation. */
export type SwitchMode = "standard" | "steep" | "fukahori" | "hybrid" | "hold" | "double" | "bull";
export type BrewAttach =
  | { kind: "generate" }
  | { kind: "library"; id: string }
  | { kind: "kpro"; snapshot: BrewRoastSnapshot }
  | { kind: "none" };

export interface BrewRoastSnapshot {
  label: string;
  brew: BrewId;
  roastStyle: RoastStyleId;
  drinkPlan: DrinkPlan;
  process: ProcessId;
  level?: number;
  farmAltitudeM?: number;
  flavors: FlavorId[];
  densityClass?: DensityClass;
  varietyName?: string;
  beanSize?: BeanSize;
  /** Roast day from the library journal (YYYY-MM-DD). */
  roastedOn?: string;
}

export interface BrewQuery {
  method: BrewMethod;
  roastStyle: RoastStyleId;
  drinkPlan: DrinkPlan;
  daysSinceRoast: number;
  kitchenAltitudeM?: number;
  process?: ProcessId;
  flavors?: FlavorId[];
  densityClass?: DensityClass;
  varietyName?: string;
  beanSize?: BeanSize;
  /** Override the method-card dose (g). Water and steps follow. */
  coffeeG?: number;
  /** Override brew water per gram (cup ratio for AeroPress Light). */
  ratio?: number;
  /** Hario Switch valve pattern. When omitted, `suggestedSwitchMode` picks one. */
  switchMode?: SwitchMode;
  /** Championship / shop script. When omitted, `suggestedTechniqueId` picks one. */
  technique?: string;
  /**
   * "everyday" picks the method's simple daily technique (when `technique` is not set) and keeps the coffee's own
   * dose, ratio, temperature and grind instead of the technique's. Default "tuned".
   */
  techniqueMode?: TechniqueMode;
  /** UI language for helper / why copy. Card numbers stay the same. */
  locale?: Locale;
  /** Brew destination the roast was designed for (Generate / .kpro). Not set for This bag. */
  roastBrew?: BrewId;
  /** Kitchen brew water, by alkalinity. */
  water?: WaterId;
  /** What the brewer holds, water + grounds (ml). Water beyond it becomes bypass; the cup stays the same. */
  brewerMl?: number;
}

/**
 * Brew water by what it does to the cup. Alkalinity (KH) buffers acids: SCA targets
 * ~40 mg/L CaCO₃; hard tap water is often well above 80 and flattens acidity.
 */
export type WaterId = "unknown" | "recipe" | "soft" | "hard";
export const WATERS: WaterId[] = ["unknown", "recipe", "soft", "hard"];
const WATER_KEY = "kaffe.brew.water";

export function loadKitchenWater(): WaterId {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(WATER_KEY);
    return WATERS.includes(raw as WaterId) ? (raw as WaterId) : "unknown";
  } catch {
    return "unknown";
  }
}

export function saveKitchenWater(water: WaterId): void {
  try {
    if (water === "unknown") localStorage.removeItem(WATER_KEY);
    else localStorage.setItem(WATER_KEY, water);
  } catch {
    /* quota / private mode */
  }
}

export type StepKind = "pour" | "bloom" | "wait" | "swirl" | "stir" | "press" | "flip" | "open" | "close" | "remove" | "serve";
export type StepMotion = "swirl" | "stir-ns-ew" | "spiral" | "center" | "press" | "flip" | "stir-round" | "break" | "skim" | "open" | "close" | "remove" | "decant";

/**
 * One card of a recipe. Only `at`, `title` and `detail` are required (Mine recipes and shared links carry just
 * those); the rest is optional metadata the built-in recipes add so the timer can show a pour window and motion.
 */
export interface BrewStep {
  at: string;
  title: string;
  detail: string;
  kind?: StepKind;
  /** Seconds from the start by which this pour should be finished (the rest of the card is waiting). */
  pourEndS?: number;
  /** Scale reading (g) when the pour ends / when it starts. */
  toG?: number;
  fromG?: number;
  motion?: StepMotion;
  /** Longer "why" text behind the (i) of the card; the visible `detail` stays one short line. */
  note?: string;
}

/** Kinds that are a single action, not a stretch of time: shown as a compact event row. */
export const INSTANT_KINDS: readonly StepKind[] = ["open", "close", "remove", "flip", "serve"];

/** Hand-pour drippers where a bloom ends with a swirl of the brewer (the Hoffmann / Rao bloom). */
const SWIRL_BLOOM_METHODS: readonly BrewMethod[] = ["v60", "kalita", "origami", "orea", "chemex", "switch", "clever"];
/** Methods whose "pour" is not a kettle pour over a bed (machine, tower or bulk fill): no pour animation. */
const NO_POUR_MOTION_METHODS: readonly BrewMethod[] = ["espresso", "coldbrew", "moka", "batch", "cupping"];

/**
 * A bloom text that says not to swirl, in English or Spanish ("Do not swirl", "No stir, no swirl", "No gires",
 * "Sin revolver ni girar"). "Do not swirl too hard" still asks for a swirl.
 */
const SAYS_NOT_TO_SWIRL =
  /\b(?:(?:do not|don['’]t|never|no) swirl(?:ing)?|without swirling|no gir(?:es|ar)|sin (?:revolver ni )?girar|sin swirl)\b(?! (?:too |very )?(?:hard|much|fast|violently)| (?:con fuerza|fuerte|demasiado))/i;

/**
 * The animation a step shows: its own `motion` if the recipe set one, otherwise the default for its kind,
 * so the same kind of step looks the same in every recipe (built-in, saved or coach-proposed).
 * A hand-pour bloom whose text says not to swirl shows the centre pour instead.
 * Only wait (and the pours of machine and bulk brewers) have no animation.
 */
export function stepMotion(step: BrewStep, method: BrewMethod): StepMotion | undefined {
  if (step.motion) return step.motion;
  switch (step.kind) {
    case "bloom":
      if (NO_POUR_MOTION_METHODS.includes(method)) return undefined;
      if (!SWIRL_BLOOM_METHODS.includes(method)) return "spiral";
      // Saved copies and shared recipes carry no pour style: their own text decides, whatever the app language.
      return SAYS_NOT_TO_SWIRL.test(step.detail) ? "center" : "swirl";
    case "pour":
      return NO_POUR_MOTION_METHODS.includes(method) ? undefined : "spiral";
    case "swirl":
      return "swirl";
    case "stir":
      return "stir-ns-ew";
    case "press":
      return "press";
    case "flip":
      return "flip";
    case "open":
      return "open";
    case "close":
      return "close";
    case "remove":
      return "remove";
    case "serve":
      return "decant";
    default:
      return undefined;
  }
}

/** How a recipe sits in the brewer: what fits, whether it was brewed as a concentrate, and how many rounds it takes. */
export interface BrewCapacity {
  brewerMl: number;
  /** Most brew water (g) the brewer takes at this dose. */
  fitG: number;
  concentrated: boolean;
  /** 1 when one brew does it; more when the dose is split (the recipe then shows one round). */
  rounds: number;
}

export interface BrewRecipe {
  method: BrewMethod;
  roastStyle: RoastStyleId;
  ratio: string;
  ratioN: number;
  coffeeG: number;
  waterG: number;
  bypassG?: number;
  cupG: number;
  /** Set when the recipe was fitted to a brewer size (see brewRecommend.ts, "Brewer size"). */
  capacity?: BrewCapacity;
  wantedC: number;
  kettleC: number;
  boilC?: number;
  cappedByBoil: boolean;
  kettleNote: string;
  timeLabel: string;
  timeS: number;
  grind: Grind;
  grindNote: string;
  /** Method / technique card dose. Clicks nudge when the cup dose leaves this. */
  cardDoseG: number;
  restLabel: string;
  restWarn?: string;
  switchMode?: SwitchMode;
  suggestedSwitchMode?: SwitchMode;
  technique?: string;
  suggestedTechnique?: string;
  /** True when the card was built in Everyday mode. */
  everyday?: boolean;
  /** The technique Tuned mode would suggest for this coffee (Everyday cards link back to it). */
  tunedTechnique?: string;
  /** SproFiler / Gaggiuino profile to load, when the script is one. */
  gaggiuino?: string;
  /** Step inputs beyond the numbers above, so a shared card rebuilds the same steps. */
  gassy?: boolean;
  natural?: boolean;
  /** Short competition or document credit for the selected recipe. */
  origin?: string;
  /**
   * Extra position inside the grinder band (−0.1…0) from a kettle a little under the
   * 92 °C floor. Whole grind words only move per ~3 °C; this keeps clicks continuous.
   */
  grindNudgeT?: number;
  steps: BrewStep[];
  why: string[];
  sources: string[];
  warnings: string[];
}

export interface BrewMethodInfo {
  id: BrewMethod;
  name: string;
  family: "pour" | "immersion" | "hybrid" | "pressure" | "cupping" | "cold";
  blurb: string;
}

const KITCHEN_KEY = "kaffe.brew.kitchenAltitudeM";
const BAG_KEY = "kaffe.brew.bag.v1";

export interface BrewBag {
  roastStyle: RoastStyleId;
  process: ProcessId;
  farmAltitudeM?: number;
  flavors: FlavorId[];
  originId?: string;
  varietyId?: string;
  /** Roast day printed on the bag (YYYY-MM-DD), so the rest days count up on their own. */
  roastedOn?: string;
}

/** True once a bag has been saved on this device (a returning user, not a first run). */
export function hasSavedBrewBag(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(BAG_KEY) != null;
  } catch {
    return false;
  }
}

export function defaultBrewBag(): BrewBag {
  return { roastStyle: "medium", process: "washed", flavors: [] };
}

const DENSITY_RANK: Record<DensityClass, number> = { soft: 0, medium: 1, hard: 2 };
const DENSITY_BY_RANK: DensityClass[] = ["soft", "medium", "hard"];

export function densityFromFarmM(metres?: number): DensityClass | undefined {
  if (metres == null || !Number.isFinite(metres)) return undefined;
  if (metres >= 1800) return "hard";
  if (metres < 1300) return "soft";
  return "medium";
}

function bumpDensity(base: DensityClass, varietyDensity?: DensityClass): DensityClass {
  if (!varietyDensity || varietyDensity === "medium") return base;
  const rank = DENSITY_RANK[base] + (varietyDensity === "hard" ? 1 : -1);
  return DENSITY_BY_RANK[Math.max(0, Math.min(2, rank))];
}

/** Lot density from origin hardness, farm metres, then a one-step variety bump. */
export function densityFromBag(
  originId?: string,
  varietyId?: string,
  farmM?: number,
): DensityClass | undefined {
  const origin = originId ? ORIGINS.find((o) => o.id === originId) : undefined;
  const variety = varietyId ? varietyById(varietyId) : undefined;
  const named = variety && variety.id !== "unknown" ? variety : undefined;
  const alt = farmM ?? origin?.typicalAltitude;

  let base: DensityClass | undefined;
  if (origin && alt != null) base = inferredDensityClass(origin, alt);
  else base = densityFromFarmM(farmM);

  if (base == null) {
    if (named?.density && named.density !== "medium") return named.density;
    return origin?.density;
  }
  return bumpDensity(base, named?.density);
}

export function leanFlavorsForVariety(varietyId?: string): FlavorId[] {
  if (!varietyId) return [];
  const variety = varietyById(varietyId);
  if (variety.id === "unknown") return [];
  return variety.flavorLean.slice(0, 2);
}

/** Density, seed size, and flavor lean This bag feeds into `recommendBrew`. */
export function bagBrewFields(bag: BrewBag): {
  process: ProcessId;
  flavors: FlavorId[];
  densityClass?: DensityClass;
  varietyName?: string;
  beanSize?: BeanSize;
} {
  const origin = bag.originId ? ORIGINS.find((o) => o.id === bag.originId) : undefined;
  const variety = bag.varietyId ? varietyById(bag.varietyId) : undefined;
  const named = variety && variety.id !== "unknown" ? variety : undefined;
  return {
    process: bag.process,
    flavors: bag.flavors.length ? bag.flavors : leanFlavorsForVariety(bag.varietyId),
    densityClass: densityFromBag(bag.originId, bag.varietyId, bag.farmAltitudeM),
    varietyName:
      [origin?.name, named?.name].filter(Boolean).join(" · ") || undefined,
    beanSize: named?.beanSize,
  };
}

export function loadBrewBag(): BrewBag {
  const fallback = defaultBrewBag();
  try {
    const raw = localStorage.getItem(BAG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BrewBag>;
    const styles: RoastStyleId[] = ["light", "medium", "dark"];
    const processes: ProcessId[] = ["washed", "natural", "honey", "anaerobic", "other"];
    const flavorIds = new Set(FLAVORS.map((f) => f.id));
    const originIds = new Set(ORIGINS.map((o) => o.id));
    const varietyIds = new Set(VARIETIES.map((v) => v.id));
    return {
      roastStyle: styles.includes(parsed.roastStyle as RoastStyleId)
        ? (parsed.roastStyle as RoastStyleId)
        : fallback.roastStyle,
      process: processes.includes(parsed.process as ProcessId)
        ? (parsed.process as ProcessId)
        : fallback.process,
      farmAltitudeM:
        parsed.farmAltitudeM != null && Number.isFinite(parsed.farmAltitudeM)
          ? clampAltitude(parsed.farmAltitudeM)
          : undefined,
      flavors: Array.isArray(parsed.flavors)
        ? parsed.flavors.filter((id): id is FlavorId => flavorIds.has(id as FlavorId)).slice(0, 2)
        : [],
      originId:
        typeof parsed.originId === "string" && originIds.has(parsed.originId)
          ? parsed.originId
          : undefined,
      varietyId:
        typeof parsed.varietyId === "string" && varietyIds.has(parsed.varietyId)
          ? parsed.varietyId
          : undefined,
      roastedOn:
        typeof parsed.roastedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.roastedOn)
          ? parsed.roastedOn
          : undefined,
    };
  } catch {
    return fallback;
  }
}

export function saveBrewBag(bag: BrewBag): void {
  try {
    localStorage.setItem(BAG_KEY, JSON.stringify(bag));
  } catch {
    /* quota / private mode */
  }
}
export const GRINDS: Grind[] = ["coarse", "medium-coarse", "medium", "medium-fine", "fine"];
export const ACID: FlavorId[] = ["fruity", "bright", "juicy", "floral", "winey"];
export const HEAVY: FlavorId[] = ["body", "deepSweet"];
const CLOGS: ProcessId[] = ["natural", "honey", "anaerobic"];
/** Championship scripts that skip a gas dump. Suggested pick never lands here while gassy. */
export const GASSY_RISKY = new Set(["bull", "du", "extractamundo", "short", "jaafar", "allonge"]);

/** Mucilage / ferment lots shed fines. Same paper-bed stall risk as a natural. */
export function processClogsPaper(process?: ProcessId): boolean {
  return process != null && CLOGS.includes(process);
}

/** ISA pressure + Antoine for water agree with this within ~0.05 °C up to 3 600 m. */
export function boilingPointC(altitudeM: number): number {
  return 100 - Math.max(0, altitudeM) / 300;
}

export function defaultMethod(brew: BrewId): BrewMethod {
  if (brew === "espresso") return "espresso";
  if (brew === "cupping") return "cupping";
  return "v60";
}

export function defaultDays(plan: DrinkPlan): number {
  return plan === "rtd" ? 2 : 4;
}

export function snapshotFromIntent(intent: RoastIntent, label: string): BrewRoastSnapshot {
  const origin = originById(intent.originId);
  const variety = varietyById(intent.varietyId);
  const style = STYLES.find((s) => s.id === intent.roastStyle);
  return {
    label,
    brew: intent.brew,
    roastStyle: intent.roastStyle,
    drinkPlan: intent.drinkPlan ?? "rest",
    process: intent.process,
    level: intent.autoLevel ? style?.level : intent.level,
    farmAltitudeM: intent.altitudeM,
    flavors: intent.flavors.filter((f) => f.weight > 0).map((f) => f.id),
    densityClass: classifyDensity(resolveDensityGL(intent, origin, variety)),
    varietyName:
      [origin.name, variety.id !== "unknown" ? variety.name : undefined].filter(Boolean).join(" · ") ||
      undefined,
    beanSize: variety.beanSize,
  };
}

/**
 * Recover a brew snapshot from a .kpro. Kaffe files carry origin, process,
 * style, Rest/RTD and flavors in `profile_description`. Other designers still
 * yield style from `recommended_level` and brew from the short name.
 */
export function snapshotFromKpro(profile: KproProfile): BrewRoastSnapshot {
  const desc = profile.description.replace(/\\v/g, "\n");
  const header = desc.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const blob = `${profile.name} ${profile.fileName} ${desc}`;
  const levelN = Number(profile.raw.recommended_level);
  const level = Number.isFinite(levelN) ? levelN : undefined;

  let roastStyle: RoastStyleId = "light";
  if (/\bdark\b/i.test(header)) roastStyle = "dark";
  else if (/\bmedium\b/i.test(header)) roastStyle = "medium";
  else if (/\blight\b/i.test(header)) roastStyle = "light";
  else if (level != null) roastStyle = level < 2.4 ? "light" : level < 4 ? "medium" : "dark";

  let brew: BrewId = "filter";
  if (/\bespresso\b/i.test(header) || /^E-/i.test(profile.name)) brew = "espresso";
  else if (/\bcupping\b/i.test(header) || /^C-/i.test(profile.name)) brew = "cupping";
  else if (/\bomni\b/i.test(header) || /^O-/i.test(profile.name)) brew = "omni";

  let process: ProcessId = "other";
  for (const id of ["washed", "natural", "honey", "anaerobic"] as const) {
    if (new RegExp(`\\b${id}\\b`, "i").test(blob)) {
      process = id;
      break;
    }
  }

  const alt = blob.match(/(\d{3,4})\s*m\b/i);
  const flavorLine = desc.split("\n").find((l) => /^Flavor:/i.test(l)) ?? "";
  const parts = header.split("·").map((s) => s.trim());
  const varietyName = parts.length >= 2 && !/^(washed|natural|honey|anaerobic|other)/i.test(parts[1])
    ? parts[1]
    : undefined;

  return {
    label: (profile.fileName.replace(/\.kpro$/i, "") || profile.name).replace(/_/g, " "),
    brew,
    roastStyle,
    drinkPlan: /Cup:\s*RTD|\bRTD\b/.test(blob) ? "rtd" : "rest",
    process,
    level,
    farmAltitudeM: alt ? Number(alt[1]) : undefined,
    flavors: parseFlavorNames(`${flavorLine} ${header}`),
    varietyName,
  };
}

export function loadKitchenAltitudeM(): number | undefined {
  try {
    const raw = localStorage.getItem(KITCHEN_KEY);
    if (raw == null || raw === "") return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? clampAltitude(n) : undefined;
  } catch {
    return undefined;
  }
}

export function saveKitchenAltitudeM(metres: number | undefined): void {
  try {
    if (metres == null || !Number.isFinite(metres)) localStorage.removeItem(KITCHEN_KEY);
    else localStorage.setItem(KITCHEN_KEY, String(clampAltitude(metres)));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clampAltitude(metres: number): number {
  return Math.max(0, Math.min(4500, Math.round(metres)));
}

export function formatBrewTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}

interface MethodStyleBase {
  ratio: number;
  wantedC: number;
  timeS: number;
  grind: Grind;
  doseG: number;
  bypassRatio?: number;
}

/**
 * Starting cards. Citations and the full argument: docs/BREW.md.
 * Light pour-over leans WBrC 2023–26 (1:14–1:16, 91–96 °C) plus Hoffmann.
 * Immersion leans Liang 2021 and Hoffmann. AeroPress leans WAC 2024–25.
 * Espresso leans WBC. Cupping is SCA protocol. Dark rows are craft.
 */
export const BASE: Record<BrewMethod, Record<RoastStyleId, MethodStyleBase>> = {
  v60: {
    light: { ratio: 16, wantedC: 96, timeS: 165, grind: "medium", doseG: 15 },
    medium: { ratio: 16.7, wantedC: 93, timeS: 155, grind: "medium", doseG: 15 },
    dark: { ratio: 17, wantedC: 90, timeS: 140, grind: "medium", doseG: 15 },
  },
  kalita: {
    light: { ratio: 16, wantedC: 96, timeS: 180, grind: "medium", doseG: 15 },
    medium: { ratio: 16.5, wantedC: 93, timeS: 170, grind: "medium", doseG: 15 },
    dark: { ratio: 17, wantedC: 90, timeS: 155, grind: "medium-coarse", doseG: 15 },
  },
  origami: {
    light: { ratio: 16, wantedC: 91, timeS: 160, grind: "medium", doseG: 15.5 },
    medium: { ratio: 16, wantedC: 93, timeS: 155, grind: "medium", doseG: 15 },
    dark: { ratio: 16.5, wantedC: 90, timeS: 145, grind: "medium", doseG: 15 },
  },
  chemex: {
    light: { ratio: 16.7, wantedC: 96, timeS: 250, grind: "medium", doseG: 30 },
    medium: { ratio: 16.7, wantedC: 93, timeS: 250, grind: "medium", doseG: 30 },
    dark: { ratio: 17, wantedC: 90, timeS: 230, grind: "medium-coarse", doseG: 30 },
  },
  switch: {
    light: { ratio: 16.7, wantedC: 96, timeS: 165, grind: "medium", doseG: 15 },
    medium: { ratio: 16.7, wantedC: 93, timeS: 165, grind: "medium-coarse", doseG: 15 },
    dark: { ratio: 16.7, wantedC: 90, timeS: 150, grind: "medium-coarse", doseG: 15 },
  },
  clever: {
    light: { ratio: 16.7, wantedC: 96, timeS: 180, grind: "medium", doseG: 15 },
    medium: { ratio: 16.7, wantedC: 93, timeS: 180, grind: "medium-coarse", doseG: 15 },
    dark: { ratio: 17, wantedC: 90, timeS: 165, grind: "medium-coarse", doseG: 15 },
  },
  aeropress: {
    light: { ratio: 6, wantedC: 96, timeS: 125, grind: "medium", doseG: 15, bypassRatio: 5 },
    medium: { ratio: 14.7, wantedC: 93, timeS: 90, grind: "medium", doseG: 15 },
    dark: { ratio: 15.3, wantedC: 85, timeS: 75, grind: "medium-coarse", doseG: 15 },
  },
  frenchpress: {
    light: { ratio: 16.7, wantedC: 96, timeS: 540, grind: "medium", doseG: 30 },
    medium: { ratio: 16.7, wantedC: 93, timeS: 540, grind: "medium-coarse", doseG: 30 },
    dark: { ratio: 16.7, wantedC: 90, timeS: 240, grind: "medium-coarse", doseG: 30 },
  },
  orea: {
    light: { ratio: 15.9, wantedC: 93, timeS: 140, grind: "medium", doseG: 17 },
    medium: { ratio: 16, wantedC: 93, timeS: 165, grind: "medium", doseG: 16 },
    dark: { ratio: 16.5, wantedC: 90, timeS: 155, grind: "medium", doseG: 16 },
  },
  coldbrew: {
    light: { ratio: 13.3, wantedC: 8, timeS: 16 * 3600, grind: "medium", doseG: 60 },
    medium: { ratio: 13.3, wantedC: 8, timeS: 14 * 3600, grind: "medium-coarse", doseG: 60 },
    dark: { ratio: 13.3, wantedC: 8, timeS: 12 * 3600, grind: "medium-coarse", doseG: 60 },
  },
  moka: {
    light: { ratio: 10, wantedC: 96, timeS: 75, grind: "medium-fine", doseG: 18 },
    medium: { ratio: 9, wantedC: 93, timeS: 70, grind: "medium-fine", doseG: 18 },
    dark: { ratio: 8, wantedC: 90, timeS: 60, grind: "fine", doseG: 18 },
  },
  espresso: {
    light: { ratio: 2.3, wantedC: 93, timeS: 28, grind: "fine", doseG: 18 },
    medium: { ratio: 2, wantedC: 92, timeS: 27, grind: "fine", doseG: 18 },
    dark: { ratio: 2, wantedC: 90, timeS: 25, grind: "fine", doseG: 18 },
  },
  cupping: {
    light: { ratio: 18.2, wantedC: 93, timeS: 240, grind: "medium-coarse", doseG: 8.25 },
    medium: { ratio: 18.2, wantedC: 93, timeS: 240, grind: "medium-coarse", doseG: 8.25 },
    dark: { ratio: 18.2, wantedC: 93, timeS: 240, grind: "medium-coarse", doseG: 8.25 },
  },
  /** Sprudge / Blue Bottle siphon ~1:12.5–1:16. No source splits by roast; Medium / Dark follow the other brewers’ −1…−3 °C. */
  siphon: {
    light: { ratio: 16, wantedC: 93, timeS: 210, grind: "medium", doseG: 24 },
    medium: { ratio: 16, wantedC: 92, timeS: 200, grind: "medium", doseG: 24 },
    dark: { ratio: 16, wantedC: 90, timeS: 190, grind: "medium-coarse", doseG: 24 },
  },
  /** Coava phin: 16 g / 100 g, 202–205 °F (94.4–96.1 °C), finish 5:00–6:00. One published recipe, so only the temperature steps by roast, inside Coava’s range. */
  phin: {
    light: { ratio: 6.25, wantedC: 96, timeS: 330, grind: "medium", doseG: 16 },
    medium: { ratio: 6.25, wantedC: 95, timeS: 330, grind: "medium", doseG: 16 },
    dark: { ratio: 6.25, wantedC: 94.5, timeS: 330, grind: "medium", doseG: 16 },
  },
  /** SCA Golden Cup 55 g/L ±10%, 92–96 °C at the grounds, 4–8 min contact. */
  batch: {
    light: { ratio: 16.5, wantedC: 95, timeS: 330, grind: "medium", doseG: 30 },
    medium: { ratio: 17, wantedC: 93, timeS: 330, grind: "medium", doseG: 30 },
    dark: { ratio: 17.5, wantedC: 92, timeS: 300, grind: "medium-coarse", doseG: 30 },
  },
};

export const BREW_METHODS: BrewMethodInfo[] = [
  { id: "v60", name: "V60", family: "pour", blurb: "Hoffmann, 4:6, Peng, Rao spin, Hedrick double bloom, Japanese iced. Suggested from roast and flavor." },
  { id: "kalita", name: "Kalita Wave", family: "pour", blurb: "Flat-bottom pulse pour. More forgiving bed than a V60; common in cafés and older WBrC routines." },
  { id: "origami", name: "Origami", family: "pour", blurb: "Faceted cone. Medina WBrC 2023: five equal 50 g pulses at 91 °C, 1:16." },
  { id: "chemex", name: "Chemex", family: "pour", blurb: "Bonded thick paper. Hoffmann V60 adaptation at 30 g : 500 g, ~4:10. Cleaner, slower than a V60." },
  { id: "switch", name: "Hario Switch", family: "hybrid", blurb: "Valve closed = immersion, open = V60. Championship and shop patterns; we suggest one from roast and flavor." },
  { id: "clever", name: "Clever", family: "hybrid", blurb: "Immersion in the cone, drain onto the cup. Same idea as the Switch, no valve to fiddle." },
  { id: "aeropress", name: "AeroPress", family: "hybrid", blurb: "WAC scripts: hot inverted (fruit), 84 °C + 50 °C bypass (sweet), 80 °C inverted (balance). Suggested from roast and flavor." },
  { id: "frenchpress", name: "French press", family: "immersion", blurb: "Hoffmann Ultimate: 30 g : 500 g, break crust at 4:00, settle, plunge only to the surface." },
  { id: "orea", name: "OREA", family: "pour", blurb: "Flat, fast drain. Wölfl WBrC 2024: 17 g / 270 g, 93 °C, four pours, ~2:20." },
  { id: "coldbrew", name: "Cold brew", family: "cold", blurb: "Hoffmann-style fridge steep: ~1:13, 12–16 h, medium grind. No kettle — altitude does not cap this." },
  { id: "moka", name: "Moka", family: "pressure", blurb: "Fill boiler with hot water to the valve, basket level, off at first blonde. Not espresso." },
  { id: "espresso", name: "Espresso", family: "pressure", blurb: "Gaggiuino / SproFiler scripts — blooming, turbo, adaptive, lever — suggested from roast and flavor. Not one 1:2 shot." },
  { id: "siphon", name: "Siphon", family: "immersion", blurb: "Vacuum brewer: water rises, steeps with the grounds, then draws down through the filter. Sprudge 1:16 at ~93 °C or Blue Bottle 24 g / 300 g at 90 °C." },
  { id: "phin", name: "Phin", family: "pour", blurb: "Vietnamese phin. Coava: 16 g / 100 g at ~95 °C, gravity press on the bed, 30 g bloom then to 100 g at 0:45, ~68 g in the cup, 5:00–6:00. Strong and small, not a pour-over." },
  { id: "batch", name: "Batch brew", family: "pour", blurb: "Automatic drip (Moccamaster-type). SCA Golden Cup 55 g/L, 92–96 °C, 4–8 min contact. Rao and Wendelboe café settings." },
  { id: "cupping", name: "Cupping", family: "cupping", blurb: "SCA protocol 8.25 g / 150 g at 93 °C, 4 min, break and skim. The academic reference cup." },
];

/** Deeper bed resists the drain. Switch / Clever are hybrids, but they empty through paper. */
export function bedResistsDose(method: BrewMethod): boolean {
  const family = BREW_METHODS.find((m) => m.id === method)?.family;
  return (
    family === "pour" ||
    method === "espresso" ||
    method === "moka" ||
    method === "switch" ||
    method === "clever"
  );
}

export const METHOD_NAME = Object.fromEntries(BREW_METHODS.map((m) => [m.id, m.name])) as Record<BrewMethod, string>;

export interface BrewTechnique {
  id: string;
  name: string;
  mechanic: string;
  flavor: string;
  blurb: string;
  timeS?: number;
  wantedC?: number;
  startC?: number;
  finishC?: number;
  doseG?: number;
  brewRatio?: number;
  bypassRatio?: number;
  grind?: Grind;
  lockTemp?: boolean;
  /** Exact SproFiler / Gaggiuino community profile name, when this script is one. */
  gaggiuino?: string;
  /** Short competition or document credit. */
  origin?: string;
  /**
   * The method's standard daily technique: the brewer maker's own routine (or a plain conventional one, labelled as a
   * Kaffe heuristic): bloom + one or two pours, one temperature, no bypass / valve tricks, no spoon stir unless the maker's guide stirs.
   * Exactly one per method. Everyday mode ignores the numeric fields above and keeps the coffee's own numbers.
   */
  everyday?: true;
  /** Added by a community pack (community/recipes/). Its steps are the contributor's, not built from the numbers. */
  community?: boolean;
  contributor?: string;
  /** https link a community recipe comes from. */
  sourceUrl?: string;
  steps?: BrewStep[];
}

export type { TechniqueMode };

const TECHNIQUES: Partial<Record<BrewMethod, BrewTechnique[]>> = {
  switch: [
    {
      id: "standard",
      everyday: true,
      name: "Standard Switch",
      mechanic: "Closed bloom 30 s, fill closed, open at 2:00, swirl",
      flavor: "Easy / balanced",
      blurb: "Hario's own Switch recipe: closed bloom, fill, steep two minutes with the valve closed, open and swirl once. One temperature, no stir.",
      timeS: 180,
    },
    {
      id: "steep",
      name: "Steep + release",
      mechanic: "Closed the whole steep, open to drain",
      flavor: "Body / chocolate",
      blurb: "Hoffmann daily driver. Forgiving, more body. Best for Dark, heavy/sweet roasts, and naturals that clog.",
      timeS: 165,
    },
    {
      id: "fukahori",
      name: "Closed bloom → open pour",
      mechanic: "Closed bloom, then open for the rest",
      flavor: "Fruit / clarity",
      blurb: "Emi Fukahori / MAME shops. Closed bloom then open pour. Her WBrC 2018 win was the GINA 80/95/80 (on Clever here).",
      timeS: 140,
    },
    {
      id: "hybrid",
      name: "Super Hybrid",
      mechanic: "Closed bloom → open mid pours → closed last pour → open drain",
      flavor: "Sweet / rounded",
      blurb: "Tetsu Kasuya 2025 Super Hybrid. Sweetness and body without a harsh finish. Default for Light without a loud acid goal.",
      timeS: 210,
    },
    {
      id: "hold",
      name: "Closed first, open last",
      mechanic: "Closed bloom + first pour, open last pour",
      flavor: "Balanced / Medium",
      blurb: "Shop hybrid: more body than Fukahori, more clarity than a full steep. Suggested for Medium washed cups.",
      timeS: 160,
    },
    {
      id: "double",
      name: "Double immersion",
      mechanic: "Closed pulse, drain, closed pulse, drain",
      flavor: "Clean / controlled",
      blurb: "Ryan Wibawa (WBrC 2024, 3rd on a Switch). Two short immersions. Cleaner than one long steep.",
      timeS: 130,
    },
    {
      id: "jaafar",
      name: "Open pour, closed finish",
      mechanic: "Open 100 g spiral · close at 1:00 for the last 100 g · open at 2:00",
      flavor: "Clarity / floral",
      blurb: "Nas Jaafar, World Brewers Cup 2026 champion (Malaysia). Round-one routine: 15 g / 200 g at 92 °C, ~2:10, on a UFO cone over a Switch base. Percolate for clarity, immerse the second half for sweetness. No bloom — wait until the lot is degassed.",
      timeS: 130,
      wantedC: 92,
      doseG: 15,
      brewRatio: 13.3,
      lockTemp: true,
    },
    {
      id: "bull",
      name: "Open first, then steep",
      mechanic: "Valve open for the first pour, close to steep, open to drain",
      flavor: "Acid then sweet",
      blurb: "Justin Bull, US Brewers Cup 2025 (then WBrC hybrid 40% percolation / 60% immersion). Open first for acidity, closed steep for sweetness and body. The inverse of closed-first.",
      timeS: 145,
    },
  ],
  aeropress: [
    {
      id: "stanica",
      name: "Hot inverted + bypass",
      mechanic: "Inverted concentrate at ~96 °C, dilute",
      flavor: "Fruit / acid",
      blurb: "George Stanica, WAC 2024. Hot inverted 18 g / 100 g at 96 °C, press ~76–79 g, dilute. Bright Light filter in an AeroPress.",
      timeS: 125,
      wantedC: 96,
      lockTemp: true,
    },
    {
      id: "pop",
      name: "Tempered upright",
      mechanic: "Upright 84 °C brew, 50 °C bypass in the carafe",
      flavor: "Sweet / defined",
      blurb: "Némo Pop, WAC 2025. The temperate-water recipe: 18 g, 100 g at 84 °C, 70 g bypass at 50 °C. Sweetness and definition, less bitterness.",
      timeS: 70,
      wantedC: 84,
      finishC: 50,
      doseG: 18,
      brewRatio: 5.6,
      bypassRatio: 3.9,
      grind: "medium-coarse",
      lockTemp: true,
    },
    {
      id: "merikanto",
      name: "Cool inverted",
      mechanic: "Inverted, 80 °C, gentle stir, no bypass",
      flavor: "Sweet-sour balance",
      blurb: "Tuomas Merikanto, WAC 2021. 18 g / 200 g at 80 °C, coarse, almost no agitation — temperate water to strip astringency off a Light roast.",
      timeS: 120,
      wantedC: 80,
      doseG: 18,
      brewRatio: 11.1,
      grind: "medium-coarse",
      lockTemp: true,
    },
    {
      id: "wendelien",
      name: "Fast concentrate",
      mechanic: "Inverted 30 g / 100 g, 40 s press, dilute",
      flavor: "Acid + sweet",
      blurb: "Wendelien van Bunnik, WAC 2019. Short, violent concentrate, then bypass and cool the cup to ~60 °C. Acidity and sweetness together.",
      timeS: 60,
      wantedC: 92,
      doseG: 30,
      brewRatio: 3.3,
      bypassRatio: 4,
      grind: "medium-coarse",
      lockTemp: true,
    },
    {
      id: "little",
      name: "Stirred inverted + hot bypass",
      mechanic: "Inverted 94 g at 92 °C, 35 stirs, press 1:40–2:10, 150 g bypass at 90 °C",
      flavor: "Sweet / clean",
      blurb: "Jibbi Little, WAC 2022 champion (Australia). 18 g, coarse and sifted, 94 g at 92 °C stirred 35 times, flip at 1:30, press to 2:10, then 150 g at 90 °C. Aims for ~1.30–1.35% TDS in the cup.",
      timeS: 130,
      wantedC: 92,
      finishC: 90,
      doseG: 18,
      brewRatio: 5.2,
      bypassRatio: 8.3,
      grind: "coarse",
      lockTemp: true,
    },
    {
      id: "tay",
      name: "Mid-brew charge",
      mechanic: "Add 2 g more grounds at 0:45, then room-temp + hot bypass",
      flavor: "Aroma / Kenya-like",
      blurb: "Tay Wipvasutt, WAC 2023. 16 g in, 2 g more mid-brew, press ~75 g, then room-temp water then hot. Aroma without a second temperate kettle.",
      timeS: 125,
      wantedC: 89,
      doseG: 18,
      brewRatio: 5.6,
      bypassRatio: 3.1,
      grind: "medium-coarse",
      lockTemp: true,
    },
    {
      id: "classic",
      name: "Standard upright",
      mechanic: "Upright, pour, stir 10 s at 0:40, press at 1:00",
      flavor: "Easy / balanced",
      blurb: "The common upright AeroPress routine: pour, one short stir, steep about a minute, press. One temperature, no flip. Kaffe heuristic.",
      timeS: 90,
    },
    {
      id: "standard",
      everyday: true,
      name: "Standard AeroPress",
      mechanic: "Upright, pour, stir ~3 s, plunger in for a vacuum, press at ~1:10",
      flavor: "Easy / balanced",
      blurb: "AeroPress's own Signature Brew: pour, stir gently for a few seconds, plunger in to hold a vacuum, wait about a minute, press gently until the hiss. One temperature, no flip.",
      timeS: 100,
    },
  ],
  v60: [
    {
      id: "standard",
      everyday: true,
      name: "Standard V60",
      mechanic: "Bloom ~3x dose, pour to 60%, pour to the full water",
      flavor: "Easy / balanced",
      blurb: "Hario's basic V60 recipe: a bloom, two even pours in circles, no stir, drawdown in about 2:30–3:00.",
      timeS: 165,
    },
    {
      id: "hoffmann",
      name: "Hoffmann Ultimate",
      mechanic: "Bloom, 60% pour, stir N–S / E–W",
      flavor: "Balanced / daily",
      blurb: "James Hoffmann’s Ultimate V60. Body and evenness. The default when you have no stronger flavor goal.",
      timeS: 165,
    },
    {
      id: "kasuya-acid",
      name: "4:6 · acidity",
      mechanic: "Larger first pour of the first 40%",
      flavor: "Bright / juicy",
      blurb: "Tetsu Kasuya, WBrC 2016. First 40% sets acid vs sweet: more water in pour 1 = more acidity. Then three equal pours for strength.",
      timeS: 210,
      wantedC: 92,
      lockTemp: true,
    },
    {
      id: "kasuya-sweet",
      name: "4:6 · sweetness",
      mechanic: "Smaller first pour of the first 40%",
      flavor: "Honey / sweet",
      blurb: "Same 4:6 method. Less water in pour 1, more in pour 2 — Kasuya’s own WBrC 2016 cup was this sweet side.",
      timeS: 210,
      wantedC: 92,
      lockTemp: true,
    },
    {
      id: "peng",
      name: "Split-temp finish",
      mechanic: "96 °C bloom and mid pour, 80 °C last pour",
      flavor: "Floral / clean finish",
      blurb: "George Peng, WBrC 2025 (Solo, adapted here to a V60). Hot front for structure, cool last pour to keep florals and cut late bitterness.",
      timeS: 105,
      wantedC: 96,
      finishC: 80,
      brewRatio: 14,
    },
    {
      id: "chad",
      name: "One-pour center",
      mechanic: "Bloom, then one continuous centre pour. No spirals.",
      flavor: "Clear / tea-like",
      blurb: "Chad Wang, WBrC 2017. 15 g / 250 g at 92 °C, ~2:00. He skipped pre-warming the cone and poured only in the centre.",
      timeS: 120,
      wantedC: 92,
    },
    {
      id: "rao",
      name: "Rao spin",
      mechanic: "Aggressive bloom spin, two pours, gentle spins",
      flavor: "Even / high extraction",
      blurb: "Scott Rao. Plastic V60, 20 g / 330 g at ~97 °C, 4:00–4:30. The spin levels the bed so you can push extraction without bitterness.",
      timeS: 255,
      wantedC: 97,
      doseG: 20,
      brewRatio: 16.5,
      lockTemp: true,
    },
    {
      id: "hedrick",
      name: "Double bloom + one pour",
      mechanic: "45 g, 90 g, then a fast centre pour. No swirl on the blooms.",
      flavor: "Clear / gassy lots",
      blurb: "Lance Hedrick. Two blooms dump CO₂ so the main pour does not channel. Suggested while a Light Rest lot is still gassy.",
      timeS: 150,
    },
    {
      id: "winton",
      name: "Five pours, cooler after bloom",
      mechanic: "60 g bloom at 93 °C, then four 60 g pours at 88 °C. No stir; swirl at the end.",
      flavor: "Clarity / sweetness",
      blurb: "Matt Winton, World Brewers Cup 2021 champion (Switzerland). 20 g / 300 g. Each pour starts when the bed is almost drained; the cooler water after the bloom keeps it sweet and clear.",
      timeS: 160,
      wantedC: 93,
      finishC: 88,
      doseG: 20,
      brewRatio: 15,
      lockTemp: true,
    },
    {
      id: "hoffmann1",
      name: "Better 1-cup",
      mechanic: "50 g bloom + swirl, then four 50 g pours by 2:00, swirl, ~3:00",
      flavor: "Even / one cup",
      blurb: "James Hoffmann’s “A Better 1-Cup V60” (2023). 15 g / 250 g, freshly boiled water for lighter roasts, medium-fine. Small pulses keep a 15 g bed even.",
      timeS: 180,
      wantedC: 99,
      doseG: 15,
      brewRatio: 16.7,
      grind: "medium-fine",
      lockTemp: true,
    },
    {
      id: "iced",
      name: "Japanese iced",
      mechanic: "Hot brew onto ice in the server · 60% hot / 40% ice",
      flavor: "Bright / flash-chill",
      blurb: "Hoffmann iced filter. Not cold brew — aromatics lock in as the coffee hits ice. Grind a click finer. Select this when you want a cold cup.",
      timeS: 165,
      wantedC: 96,
      brewRatio: 10,
      bypassRatio: 6.7,
      grind: "medium-fine",
    },
  ],
  kalita: [
    {
      id: "standard",
      everyday: true,
      name: "Standard Kalita",
      mechanic: "Bloom ~3x dose, then the rest in two circular pours",
      flavor: "Easy / even",
      blurb: "Kalita's own Wave method: bloom, then the rest of the water in circular increments. No stir.",
      timeS: 180,
    },
    {
      id: "wave",
      name: "Café pulses",
      mechanic: "Centre pulses, keep a flat bed",
      flavor: "Even / daily",
      blurb: "Classic flat-bottom recipe. Forgiving. Suggested for Medium / Dark.",
      timeS: 180,
    },
    {
      id: "april",
      name: "April two pours",
      mechanic: "Two 100 g pours: circles for 30 g, then the centre for 70 g",
      flavor: "Clarity / sweet",
      blurb: "Patrik Rolf (April, WBrC 2019 runner-up). 13 g / 200 g at 94 °C, medium-fine, ~2:30–3:00. Written for the flat April brewer; runs on any flat bottom.",
      timeS: 165,
      wantedC: 94,
      doseG: 13,
      brewRatio: 15.4,
      grind: "medium-fine",
      lockTemp: true,
    },
    {
      id: "wendelboe",
      name: "Wendelboe filter",
      mechanic: "~60 g stirred bloom, from ~0:30 pour on to ~200 g and keep circling to the full weight (pouring takes 2–2.5 min), ~1 min drawdown, stir the brew",
      flavor: "Clean / sweet",
      blurb: "Tim Wendelboe (Oslo). 65 g/L, medium-fine, ~3:00–3:30 total. Over 3:30 → coarser; well under 2:00 → finer.",
      timeS: 195,
      brewRatio: 15.4,
      doseG: 30,
      grind: "medium-fine",
    },
    {
      id: "mccarthy",
      name: "Column / low agitation",
      mechanic: "Bloom, then keep a water column — no aggressive spirals",
      flavor: "Sweet / low bitter",
      blurb: "James McCarthy, WBrC 2013. Kalita Wave, 24 g / 380 g, just off boil, ~3:30. Restricted flow so the column absorbs agitation and pulls sweetness, not bitterness.",
      timeS: 210,
      doseG: 24,
      brewRatio: 15.8,
    },
  ],
  origami: [
    {
      id: "medina",
      name: "Five equal pulses",
      mechanic: "Five 50 g-style pulses, 30 s apart",
      flavor: "Even / Light",
      blurb: "Carlos Medina, WBrC 2023. 15.5–16 g / 250 g at 91 °C. The current Origami card.",
      timeS: 160,
      wantedC: 91,
    },
    {
      id: "du",
      name: "Three pours, no bloom",
      mechanic: "60 → 140 → 240, no separate bloom, ~1:46",
      flavor: "Vivid acid / floral",
      blurb: "Jia-Ning Du, WBrC 2019. 16 g / 240 g at 94 °C. Fast, high-energy extraction — the first Origami world win.",
      timeS: 106,
      wantedC: 94,
      doseG: 16,
      brewRatio: 15,
    },
    {
      id: "daily",
      everyday: true,
      name: "Standard Origami",
      mechanic: "Bloom, pour to 60%, pour to the end",
      flavor: "Easy / daily",
      blurb: "Plain pour-over routine: a bloom, two pours in circles, one temperature, no stir. Kaffe heuristic.",
      timeS: 160,
    },
  ],
  orea: [
    {
      id: "wolfl",
      name: "Wölfl pulses",
      mechanic: "Four pours, fast flat bed, ~2:20",
      flavor: "Clean / Light",
      blurb: "Martin Wölfl, WBrC 2024. 17 g / 270 g at 93 °C. The current OREA card.",
      timeS: 140,
      wantedC: 93,
    },
    {
      id: "hsu",
      name: "Cool first, then hot",
      mechanic: "First pour 70 °C, then 95 °C pulses",
      flavor: "Wild fruit / tame ferment",
      blurb: "Shih Yuan Hsu, WBrC 2022. 14 g / 200 g. Cool opening tames fermented fruit; hotter pulses build sweetness. The inverse of Peng.",
      timeS: 120,
      wantedC: 95,
      startC: 70,
      doseG: 14,
      brewRatio: 14.3,
      lockTemp: true,
    },
    {
      id: "daily",
      everyday: true,
      name: "Standard OREA",
      mechanic: "Bloom, pour to 60%, pour to the end",
      flavor: "Easy / daily",
      blurb: "Plain pour-over routine: a bloom, two pours in circles, one temperature, no stir. Kaffe heuristic.",
      timeS: 160,
    },
  ],
  frenchpress: [
    {
      id: "hoffmann",
      name: "Hoffmann settle",
      mechanic: "Break at 4:00, settle to ~9:00, plunge to the surface",
      flavor: "Clean / Light",
      blurb: "Ultimate French Press. The long settle drops silt. Suggested for Light.",
      timeS: 540,
    },
    {
      id: "wendelboe",
      name: "Wendelboe press",
      mechanic: "Half the water, stir, top up, 4–5 min, stir and skim, press slowly, wait",
      flavor: "Clean / sweet",
      blurb: "Tim Wendelboe. 65–70 g/L with boiling water, filter grind or a touch finer. Skim the foam and let it settle 1–5 min before a gentle pour.",
      timeS: 480,
      wantedC: 99,
      brewRatio: 15.4,
      grind: "medium",
      lockTemp: true,
    },
    {
      id: "standard",
      everyday: true,
      name: "Standard French press",
      mechanic: "Pour, stir once, lid on, press at 4:00, pour out",
      flavor: "Body / easy",
      blurb: "Plain French press routine: all the water, one gentle stir, four minutes, press slowly and pour it all out. Kaffe heuristic.",
      timeS: 240,
    },
    {
      id: "classic",
      name: "Classic 4:00",
      mechanic: "Break, plunge, pour — no long settle",
      flavor: "Body / Dark",
      blurb: "Four-minute press. More body, more silt. Suggested for Dark or heavy/sweet.",
      timeS: 240,
    },
  ],
  coldbrew: [
    {
      id: "rtd",
      everyday: true,
      name: "Fridge ready",
      mechanic: "~1:13, 12–16 h in the fridge",
      flavor: "Smooth / daily",
      blurb: "Hoffmann-style ready-to-drink. Suggested for Light.",
      timeS: 16 * 3600,
      brewRatio: 13.3,
    },
    {
      id: "kyoto",
      name: "Kyoto slow drip",
      mechanic: "Ice water drips through the bed, ~1 drop / 2 s, 5 h+",
      flavor: "Sweet / clear cold",
      blurb: "Slow-drip (“Dutch”) tower, e.g. Hario Water Dripper. 60 g to ~500 g of ice + water, coarse, then dilute to taste. Clearer than a steep; suits light, fruity lots.",
      timeS: 5 * 3600,
      brewRatio: 8.3,
      grind: "coarse",
    },
    {
      id: "concentrate",
      name: "Concentrate + dilute",
      mechanic: "1:8 fridge steep, then cut with water or ice",
      flavor: "Heavy / travel",
      blurb: "Counter Culture concentrate. Suggested for Dark or when you want a stronger base.",
      timeS: 14 * 3600,
      brewRatio: 8,
    },
  ],
  clever: [
    {
      id: "standard",
      everyday: true,
      name: "Standard Clever",
      mechanic: "Pour all the water, lid on, steep ~3:00, drain on the cup",
      flavor: "Easy / even",
      blurb: "Plain Clever routine: all the water at once, steep about three minutes, set it on the cup to drain. No stir. Kaffe heuristic.",
      timeS: 180,
    },
    {
      id: "steep",
      name: "Steep then drain",
      mechanic: "On the counter ~2:00, then on the cup",
      flavor: "Body / even",
      blurb: "Full immersion, then drain. Suggested for Dark, heavy, or naturals.",
      timeS: 180,
    },
    {
      id: "short",
      name: "Short steep",
      mechanic: "On the counter ~1:15, then drain",
      flavor: "Brighter / Light",
      blurb: "Less contact, more clarity. Suggested for Light + acid.",
      timeS: 90,
    },
    {
      id: "gina",
      name: "80 / 95 / 80",
      mechanic: "Closed 80 °C, open 95 °C, closed 80 °C",
      flavor: "Layered sweet → open → juicy",
      blurb: "Emi Fukahori, WBrC 2018 on a GINA. Maps to a Clever: immerse cool (sweetness), drip hot (layers), immerse cool (juicy body). The world-winning temperature switch.",
      timeS: 210,
      wantedC: 95,
      startC: 80,
      finishC: 80,
      doseG: 17,
      brewRatio: 12.9,
      lockTemp: true,
    },
  ],
  espresso: [
    {
      id: "adaptive-light",
      name: "Adaptive Light",
      mechanic: "Flow-aware, descending pressure after a hold",
      flavor: "Sweet / clear",
      blurb: "SproFiler Adaptive for Light Roast. Descending pressure for sweetness and clarity at the expense of body. Light default on a Gaggiuino.",
      timeS: 35,
      wantedC: 93,
      brewRatio: 2.3,
      gaggiuino: "Adaptive for Light Roast",
    },
    {
      id: "blooming",
      name: "Blooming",
      mechanic: "Flow-controlled fill, long soak, then extract",
      flavor: "Floral / pour-over-like",
      blurb: "SproFiler Blooming espresso. Saturate the puck, then extract. Best for Light, complex lots — flavours like a pour-over, less sour sharpness.",
      timeS: 55,
      wantedC: 93,
      brewRatio: 2.2,
      gaggiuino: "Blooming espresso",
    },
    {
      id: "extractamundo",
      name: "Turbo",
      mechanic: "Fast fill to 4.5 bar, short soak, 3 ml/s capped at 6 bar",
      flavor: "Fruit / high extraction",
      blurb: "SproFiler Extractamundo Dos! IUIUIU turbo. Light roasts, ~15–20 s. Paper in the basket if you use a VST/IMS.",
      timeS: 18,
      wantedC: 93,
      brewRatio: 2.3,
      grind: "fine",
      lockTemp: true,
      gaggiuino: "Extractamundo Dos!",
    },
    {
      id: "lhl",
      name: "Low–high–low",
      mechanic: "Fast 1:3.5, pressure up then down. Needs scales.",
      flavor: "Bright / less harsh",
      blurb: "SproFiler Low High Low. 17 g → 60 g. High ratio, lower TDS, fewer harsh notes on Light. Phase-2 flow 5–8 g/s, 5–7 bar.",
      timeS: 22,
      wantedC: 92,
      doseG: 17,
      brewRatio: 3.5,
      lockTemp: true,
      gaggiuino: "Low High Low",
    },
    {
      id: "londinium",
      name: "Londinium / lever",
      mechanic: "Lever-style rise, then a declining spring",
      flavor: "Syrup / body",
      blurb: "SproFiler Londinium (Leva 6 / Leva 9 are the same family). Smooth, syrupy, works across roasts. Medium and heavy/sweet default.",
      timeS: 28,
      wantedC: 92,
      brewRatio: 2,
      gaggiuino: "Londinium",
    },
    {
      id: "adaptive-dark",
      name: "Adaptive Dark",
      mechanic: "Lower temp, higher hold pressure, slower tail flow",
      flavor: "Creamy / chocolate",
      blurb: "SproFiler Adaptive Dark Roast. Cooler (~88 °C), creamier Dark shot.",
      timeS: 36,
      wantedC: 88,
      brewRatio: 2,
      lockTemp: true,
      gaggiuino: "Adaptive Dark Roast",
    },
    {
      id: "standard",
      everyday: true,
      name: "Standard espresso",
      mechanic: "Prepared puck, 9 bar, stop at the target yield",
      flavor: "Classic / café",
      blurb: "Plain espresso shot: level, tamped puck, flat 9 bar, stop at the yield. Dial by yield and time. Kaffe heuristic.",
      timeS: 27,
    },
    {
      id: "stock",
      name: "Stock 9 bar",
      mechanic: "Pump-on 9 bar, you stop the shot",
      flavor: "Classic / café",
      blurb: "SproFiler Stock - 9 Bar. Stock Gaggia Classic feel. Dial by time or weight like before the mod. 9 bar is a ceiling, not a target.",
      timeS: 27,
      wantedC: 93,
      brewRatio: 2,
      gaggiuino: "Stock - 9 Bar",
    },
    {
      id: "allonge",
      name: "Rao allongé",
      mechanic: "No pre-infusion, 8–9 bar, 4–4.5 ml/s, 1:4–1:6 in 30–60 s",
      flavor: "Acid / fruit / high extraction",
      blurb: "Scott Rao’s allongé (Decent documentation). 18 g → ~90 g at ~92 °C, ground coarser than espresso. For light to ultra-light roasts; aims at ~22–23% extraction.",
      timeS: 45,
      wantedC: 92,
      brewRatio: 5,
      grind: "fine",
      lockTemp: true,
    },
    {
      id: "filter",
      name: "Filter on espresso",
      mechanic: "Paper in the basket, 1:5, then dilute ~230 g",
      flavor: "Filter cup / machine only",
      blurb: "SproFiler Filter. Coarser than espresso, paper + puck screen, pull ~5:1, cut with 225–250 g water. When the Gaggia is the only brewer.",
      timeS: 110,
      wantedC: 89,
      brewRatio: 5,
      bypassRatio: 13,
      grind: "medium-fine",
      lockTemp: true,
      gaggiuino: "Filter",
    },
  ],
  chemex: [
    {
      id: "standard",
      everyday: true,
      name: "Standard Chemex",
      mechanic: "Small bloom ~30 s, then slow circular pours",
      flavor: "Easy / clean",
      blurb: "CHEMEX's own instructions: a small circular bloom, about 30 s, then the rest poured slowly in circles. No stir.",
    },
    {
      id: "hoffmann",
      name: "Hoffmann Chemex",
      mechanic: "Bloom, 60% pour, stir and shake — 30 g : 500 g, ~4:10",
      flavor: "Clean / paper",
      blurb: "Hoffmann Chemex as a V60. Thick bonded paper, slower and cleaner than a cone.",
    },
    {
      id: "stumptown",
      name: "Stumptown Chemex",
      mechanic: "150 g bloom, wiggle to 450 g, top to 700 g, ~4:00",
      flavor: "Clean / full",
      blurb: "Stumptown brew guide. 42 g / 700 g just off boil (~96 °C), kosher-salt grind. Bigger batch, fuller cup than the V60-style Chemex.",
      timeS: 240,
      wantedC: 96,
      doseG: 42,
      brewRatio: 16.7,
      grind: "medium-coarse",
    },
  ],
  siphon: [
    {
      id: "sprudge",
      everyday: true,
      name: "Sprudge siphon",
      mechanic: "Water up, grounds in, stir 0:00 and 0:30, heat off at 2:00, draw down",
      flavor: "Balanced / clean",
      blurb: "Sprudge siphon guide. 35 g / 560 g (1:16), ~93 °C held once risen, beach-sand grind, ~3:30 total.",
      timeS: 210,
      wantedC: 93,
      doseG: 35,
      brewRatio: 16,
    },
    {
      id: "bluebottle",
      name: "Blue Bottle siphon",
      mechanic: "Grounds in at 0:40, 70 s steep, heat off, 10 brisk stirs, ~60 s draw",
      flavor: "Bright / aromatic",
      blurb: "Blue Bottle’s café siphon (via Gota). 24 g / 300 g at 90 °C, medium, ~3:10. Shorter, cooler contact than Sprudge — more aromatic, lighter body.",
      timeS: 190,
      wantedC: 90,
      doseG: 24,
      brewRatio: 12.5,
      lockTemp: true,
    },
  ],
  phin: [
    {
      id: "coava",
      everyday: true,
      name: "Coava phin",
      mechanic: "30 g at 0:00, to 100 g at 0:45, gravity press on the bed, first drip 2:00–2:30, done 5:00–6:00",
      flavor: "Strong / sweet",
      blurb: "Coava brew guide. 16 g / 100 g at 202–205 °F (94–96 °C), medium grind, ~68 g in the cup. Offset the lid so it does not seal; if nothing drips by 2:30, lift the press gently.",
      timeS: 330,
      wantedC: 95,
      doseG: 16,
      brewRatio: 6.25,
      grind: "medium",
    },
  ],
  batch: [
    {
      id: "sca",
      everyday: true,
      name: "SCA Golden Cup",
      mechanic: "55 g/L, 92–96 °C at the grounds, 4–8 min contact, 2.5–5 cm bed",
      flavor: "Reference / balanced",
      blurb: "SCA Golden Cup and certified-brewer standard. Aim for 1.15–1.35% TDS and 18–22% extraction. Stir the carafe before pouring; hold at 80–85 °C, not on a hot plate for hours.",
      timeS: 330,
      brewRatio: 18.2,
    },
    {
      id: "rao",
      name: "Rao batch brew",
      mechanic: "1:16–1:18, 3–5 cm bed, 6:00–6:30 contact, no bypass under ~4 L",
      flavor: "Sweet / even",
      blurb: "Scott Rao, Batch Brew Basics. Coarse (the coarsest ~15% of the dial), deep enough bed, a program that finishes spraying by ~4:30. Keep batches under 2 L for evenness.",
      timeS: 375,
      brewRatio: 17,
      grind: "medium-coarse",
    },
    {
      id: "wendelboe",
      name: "Wendelboe machine",
      mechanic: "65 g/L in a rinsed filter, stir when dripping starts, stir the carafe",
      flavor: "Clean / stronger",
      blurb: "Tim Wendelboe’s home filter-machine method. 32.5 g / 500 g, ~3:00–3:30. A stronger cup than the SCA box — Nordic style.",
      timeS: 195,
      brewRatio: 15.4,
      doseG: 32.5,
    },
  ],
  moka: [
    {
      id: "hoffmann",
      name: "Hoffmann moka",
      mechanic: "Hot fill to the valve, no tamp, off at first blonde",
      flavor: "Body / chocolate",
      blurb: "Hoffmann moka. Not espresso — stop when the stream turns honey.",
    },
    {
      id: "standard",
      everyday: true,
      name: "Standard moka",
      mechanic: "Fill to the valve, no tamp, low heat, off once it has all risen",
      flavor: "Body / classic",
      blurb: "Bialetti's own moka routine: water to the safety valve, funnel filled and not pressed, low heat, off when the coffee has risen and gurgles.",
    },
  ],
  cupping: [
    {
      id: "sca",
      everyday: true,
      name: "SCA cupping",
      mechanic: "8.25 g / 150 g, 93 °C, 4 min, break and skim",
      flavor: "Reference / even",
      blurb: "SCA cupping protocol. The academic reference cup, not a drink recipe.",
    },
  ],
};

export const SWITCH_MODES = (TECHNIQUES.switch ?? []).map((t) => ({
  id: t.id as SwitchMode,
  name: t.name,
  valve: t.mechanic,
  blurb: t.blurb,
  timeS: t.timeS,
}));

const RECIPE_ORIGIN: Partial<Record<BrewMethod, Record<string, string>>> = {
  switch: {
    standard: "Hario · Switch recipe",
    steep: "Hoffmann · daily driver",
    fukahori: "Fukahori / MAME · shop recipe",
    hybrid: "Kasuya · Super Hybrid 2025",
    hold: "Shop hybrid",
    double: "WBrC 2024 · Ryan Wibawa (3rd)",
    bull: "US Brewers Cup 2025 · Justin Bull",
    jaafar: "WBrC 2026 · Nas Jaafar (round one)",
  },
  aeropress: {
    stanica: "WAC 2024 · George Stanica",
    pop: "WAC 2025 · Némo Pop",
    merikanto: "WAC 2021 · Tuomas Merikanto",
    wendelien: "WAC 2019 · Wendelien van Bunnik",
    tay: "WAC 2023 · Tay Wipvasutt",
    classic: "Kaffe heuristic · standard upright",
    standard: "AeroPress · Signature Brew",
    little: "WAC 2022 · Jibbi Little",
  },
  v60: {
    standard: "Hario · basic V60 recipe",
    hoffmann: "Hoffmann · Ultimate V60",
    "kasuya-acid": "WBrC 2016 · Tetsu Kasuya",
    "kasuya-sweet": "WBrC 2016 · Tetsu Kasuya",
    peng: "WBrC 2025 · George Peng (Solo)",
    chad: "WBrC 2017 · Chad Wang",
    rao: "Rao · V60 spin",
    hedrick: "Hedrick · double bloom",
    iced: "Hoffmann · Japanese iced",
    winton: "WBrC 2021 · Matt Winton",
    hoffmann1: "Hoffmann · Better 1-Cup (2023)",
  },
  kalita: {
    standard: "Kalita · pour-over method",
    wave: "Café / older WBrC",
    mccarthy: "WBrC 2013 · James McCarthy",
    april: "April · Patrik Rolf (WBrC 2019 2nd)",
    wendelboe: "Tim Wendelboe · filter",
  },
  origami: {
    medina: "WBrC 2023 · Carlos Medina",
    du: "WBrC 2019 · Jia-Ning Du",
    daily: "Kaffe heuristic · standard Origami",
  },
  orea: {
    wolfl: "WBrC 2024 · Martin Wölfl",
    hsu: "WBrC 2022 · Shih Yuan Hsu",
    daily: "Kaffe heuristic · standard OREA",
  },
  frenchpress: {
    standard: "Kaffe heuristic · standard French press",
    hoffmann: "Hoffmann · Ultimate French Press",
    classic: "Community · 4:00 press",
    wendelboe: "Tim Wendelboe · French press",
  },
  coldbrew: {
    rtd: "Hoffmann · fridge steep",
    concentrate: "Counter Culture · concentrate",
    kyoto: "Kyoto / slow drip · Hario Water Dripper",
  },
  clever: {
    standard: "Kaffe heuristic · standard Clever",
    steep: "Hoffmann / Clever hybrid",
    short: "Community · short steep",
    gina: "WBrC 2018 · Emi Fukahori (GINA)",
  },
  espresso: {
    standard: "Kaffe heuristic · standard espresso",
    "adaptive-light": "SproFiler / Decent · Adaptive Light",
    blooming: "SproFiler / Decent · Blooming espresso",
    extractamundo: "SproFiler / IUIUIU · Extractamundo Dos",
    lhl: "SproFiler · Low High Low",
    londinium: "SproFiler / Decent · Londinium",
    "adaptive-dark": "SproFiler / Decent · Adaptive Dark",
    stock: "SproFiler · Stock 9 Bar",
    filter: "SproFiler · Filter",
    allonge: "Scott Rao · allongé (Decent)",
  },
  chemex: {
    standard: "CHEMEX · how to brew",
    hoffmann: "Hoffmann · Chemex as V60",
    stumptown: "Stumptown · Chemex guide",
  },
  siphon: {
    sprudge: "Sprudge · siphon guide",
    bluebottle: "Blue Bottle · café siphon",
  },
  phin: {
    coava: "Coava · phin",
  },
  batch: {
    sca: "SCA Golden Cup · 55 g/L",
    rao: "Scott Rao · Batch Brew Basics",
    wendelboe: "Tim Wendelboe · filter machine",
  },
  moka: {
    standard: "Bialetti · Moka Express",
    hoffmann: "Hoffmann · moka",
  },
  cupping: {
    sca: "SCA cupping protocol",
  },
};

const METHOD_ORIGIN: Partial<Record<BrewMethod, string>> = {
  v60: "Hoffmann · Ultimate V60",
  kalita: "Café / older WBrC",
  origami: "WBrC 2023 · Carlos Medina",
  chemex: "Hoffmann · Chemex as V60",
  switch: "Hoffmann · daily driver",
  clever: "Hoffmann / Clever hybrid",
  aeropress: "WAC 2024 · George Stanica",
  frenchpress: "Hoffmann · Ultimate French Press",
  orea: "WBrC 2024 · Martin Wölfl",
  coldbrew: "Hoffmann · fridge steep",
  moka: "Hoffmann · moka",
  espresso: "WBC Light cluster · 1:2–1:2.5",
  cupping: "SCA cupping protocol",
  siphon: "Sprudge · siphon guide",
  phin: "Coava · phin",
  batch: "SCA Golden Cup · 55 g/L",
};

export function techniquesFor(method: BrewMethod, locale: Locale = "en"): BrewTechnique[] {
  return [...(TECHNIQUES[method] ?? []), ...communityTechniques(method)].map((tech) => ({
    ...tech,
    name: techField(locale, method, tech.id, "name") ?? tech.name,
    flavor: techField(locale, method, tech.id, "flavor") ?? tech.flavor,
    mechanic: techField(locale, method, tech.id, "mechanic") ?? tech.mechanic,
    blurb: techField(locale, method, tech.id, "blurb") ?? tech.blurb,
    origin: tech.origin ?? RECIPE_ORIGIN[method]?.[tech.id] ?? METHOD_ORIGIN[method],
  }));
}

export function recipeOrigin(method: BrewMethod, techniqueId?: string): string | undefined {
  if (techniqueId) return RECIPE_ORIGIN[method]?.[techniqueId] ?? METHOD_ORIGIN[method];
  return METHOD_ORIGIN[method];
}

export function parseFlavorNames(text: string): FlavorId[] {
  const found: FlavorId[] = [];
  for (const f of [...FLAVORS].sort((a, b) => b.name.length - a.name.length)) {
    if (new RegExp(f.name.replace(/\s+/g, "\\s+"), "i").test(text) && !found.includes(f.id)) found.push(f.id);
  }
  return found.slice(0, 2);
}
