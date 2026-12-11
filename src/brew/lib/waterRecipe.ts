/**
 * Brew-water calculator: dose dry salts (or two concentrate bottles) into distilled water to reach a
 * target GH / KH. Pure maths; sources for the presets are listed in docs/BREW.md.
 *
 * GH and KH are in mg/L as CaCO3. A divalent cation (Mg2+ or Ca2+) at n mmol/L is n x 100.09 mg/L
 * as CaCO3. Alkalinity from bicarbonate: KH = 0.5 x mmol/L HCO3- x 100.09 (CaCO3 takes two H+).
 */
export const MM_CACO3 = 100.09;
export const MM_EPSOM = 246.47; // MgSO4.7H2O
export const MM_BICARB = 84.01; // NaHCO3
export const MM_CACL2 = 147.01; // CaCl2.2H2O
const MM_NA = 22.99;
const MM_MG = 24.305;
const MM_CA = 40.078;
const MM_SO4 = 96.06;
const MM_CL = 35.45;

export interface WaterTarget {
  /** General hardness, mg/L as CaCO3. */
  gh: number;
  /** Carbonate hardness (alkalinity), mg/L as CaCO3. */
  kh: number;
}

export type WaterPresetId = "sca" | "raoPerger" | "hedrick";

export interface WaterPreset extends WaterTarget {
  id: WaterPresetId;
  /** Share of GH supplied by calcium (CaCl2) rather than magnesium (Epsom). */
  caShare: number;
}

/**
 * Targets checked against primary sources (URLs in docs/BREW.md):
 * - SCAA Water Standard (2009): calcium hardness 68 mg/L, total alkalinity 40 mg/L. Calcium-based, so caShare 1.
 * - Rao / Perger recipe 90 GH / 42 KH and Hedrick Light & Bright 60 / 25, as printed on scottrao.com.
 */
export const WATER_PRESETS: WaterPreset[] = [
  { id: "sca", gh: 68, kh: 40, caShare: 1 },
  { id: "raoPerger", gh: 90, kh: 42, caShare: 0 },
  { id: "hedrick", gh: 60, kh: 25, caShare: 0 },
];

export type MineralSource = "salts" | "bottles";

/** Default concentrate strengths (Kaffe heuristic): g of salt per 1000 g of bottle solution. */
export const DEFAULT_BOTTLES = { hardnessGPerKg: 100, bufferGPerKg: 40 };

export interface WaterInput extends WaterTarget {
  volumeL: number;
  /** 0 = all magnesium (Epsom), 1 = all calcium (CaCl2). */
  caShare: number;
  source: MineralSource;
  bottles?: { hardnessGPerKg: number; bufferGPerKg: number };
}

export interface WaterResult {
  epsomG: number;
  bicarbG: number;
  cacl2G: number;
  /** Concentrate bottles: grams of each bottle to add (the hardness bottle holds Epsom and CaCl2 together). */
  hardnessBottleG: number;
  bufferBottleG: number;
  /** Resulting ions, mg/L. */
  mgMgL: number;
  caMgL: number;
  naMgL: number;
  sulfateMgL: number;
  chlorideMgL: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => (Number.isFinite(n) ? n : 0);

export function calcWater(input: WaterInput): WaterResult {
  const v = Math.max(0, num(input.volumeL));
  const gh = Math.max(0, num(input.gh));
  const kh = Math.max(0, num(input.kh));
  const ca = Math.min(1, Math.max(0, num(input.caShare)));
  const mmolMg = (gh * (1 - ca)) / MM_CACO3;
  const mmolCa = (gh * ca) / MM_CACO3;
  const mmolHco3 = (kh * 2) / MM_CACO3;
  const epsomG = (mmolMg * MM_EPSOM * v) / 1000;
  const cacl2G = (mmolCa * MM_CACL2 * v) / 1000;
  const bicarbG = (mmolHco3 * MM_BICARB * v) / 1000;
  const b = input.bottles ?? DEFAULT_BOTTLES;
  const hardnessBottleG = b.hardnessGPerKg > 0 ? ((epsomG + cacl2G) * 1000) / b.hardnessGPerKg : 0;
  const bufferBottleG = b.bufferGPerKg > 0 ? (bicarbG * 1000) / b.bufferGPerKg : 0;
  return {
    epsomG: r2(epsomG),
    bicarbG: r2(bicarbG),
    cacl2G: r2(cacl2G),
    hardnessBottleG: r2(hardnessBottleG),
    bufferBottleG: r2(bufferBottleG),
    mgMgL: r2(mmolMg * MM_MG),
    caMgL: r2(mmolCa * MM_CA),
    naMgL: r2(mmolHco3 * MM_NA),
    sulfateMgL: r2(mmolMg * MM_SO4),
    chlorideMgL: r2(mmolCa * 2 * MM_CL),
  };
}

/** GH / KH (mg/L as CaCO3) of a dose, for round-trip checks. */
export function hardnessOf(epsomG: number, cacl2G: number, bicarbG: number, volumeL: number): WaterTarget {
  if (volumeL <= 0) return { gh: 0, kh: 0 };
  const gh = ((epsomG * 1000) / MM_EPSOM + (cacl2G * 1000) / MM_CACL2) * MM_CACO3;
  const kh = ((bicarbG * 1000) / MM_BICARB) * 0.5 * MM_CACO3;
  return { gh: gh / volumeL, kh: kh / volumeL };
}
