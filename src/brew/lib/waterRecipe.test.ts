import { describe, expect, it } from "vitest";
import { calcWater, hardnessOf, WATER_PRESETS, MM_CACO3, MM_EPSOM } from "./waterRecipe";

const base = { volumeL: 1, caShare: 0, source: "salts" as const };

describe("calcWater", () => {
  it("one mmol of Epsom per litre gives 100.09 mg/L GH", () => {
    const r = calcWater({ ...base, gh: MM_CACO3, kh: 0 });
    expect(r.epsomG).toBeCloseTo(MM_EPSOM / 1000, 2);
    expect(r.bicarbG).toBe(0);
  });
  it("KH counts half a mole of CaCO3 per mole of bicarbonate", () => {
    // 50.045 mg/L as CaCO3 = 1 mmol/L HCO3- = 84.01 mg/L NaHCO3
    const r = calcWater({ ...base, gh: 0, kh: MM_CACO3 / 2 });
    expect(r.bicarbG).toBeCloseTo(0.084, 2);
  });
  it("Rao / Perger 90 / 42 for 2 L round-trips within rounding", () => {
    const p = WATER_PRESETS.find((x) => x.id === "raoPerger")!;
    const r = calcWater({ volumeL: 2, gh: p.gh, kh: p.kh, caShare: p.caShare, source: "salts" });
    expect(r.epsomG).toBeCloseTo(0.44, 2);
    const back = hardnessOf(r.epsomG, r.cacl2G, r.bicarbG, 2);
    expect(Math.abs(back.gh - 90)).toBeLessThan(1.5);
    expect(Math.abs(back.kh - 42)).toBeLessThan(1.5);
  });
  it("calcium share moves hardness to CaCl2", () => {
    const r = calcWater({ ...base, gh: 68, kh: 40, caShare: 1 });
    expect(r.epsomG).toBe(0);
    expect(r.cacl2G).toBeCloseTo((68 / MM_CACO3) * 0.14701, 2);
    expect(r.caMgL).toBeGreaterThan(20);
  });
  it("bottle mass carries the salt mass at the bottle strength", () => {
    const r = calcWater({ ...base, gh: 90, kh: 42, bottles: { hardnessGPerKg: 100, bufferGPerKg: 40 } });
    expect(r.hardnessBottleG).toBeCloseTo((r.epsomG * 1000) / 100, 1);
    expect(r.bufferBottleG).toBeCloseTo((r.bicarbG * 1000) / 40, 1);
  });
  it("zero or bad input gives zeros", () => {
    const r = calcWater({ ...base, volumeL: 0, gh: 90, kh: 42 });
    expect(r.epsomG + r.bicarbG + r.cacl2G).toBe(0);
    expect(calcWater({ ...base, gh: NaN, kh: -5 }).epsomG).toBe(0);
  });
});
