import { describe, expect, it } from "vitest";
import { defaultIntent, generateProfile, MIN_DEVELOPMENT_S, minDevForStyle, type RoastIntent } from "./generate";
import { expandCurve, levelToTemp, lightDoseRef, thermalDose, timeAtValue, valueAtTime } from "./curve";
import { parseKpro } from "../../shared/lib/kpro";
import { VARIETIES } from "../../shared/lib/knowledge";
import { BASELINE_KPRO } from "./template";

const STYLES = [
  ["light", 1.6],
  ["medium", 3.2],
  ["dark", 4.6],
] as const;
const VARIETY_CASES = [
  ["castillo", 1550],
  ["pink-bourbon", 1800],
  ["sl28", 1800],
  ["caturra", 1900],
] as const;

const rorAt = (poly: { t: number; v: number }[], t: number): number =>
  (((valueAtTime(poly, t + 1) ?? 0) - (valueAtTime(poly, t - 1) ?? 0)) / 2) * 60;

describe("roast model v2 (RoR-first synthesis)", () => {
  const cases: { name: string; intent: RoastIntent }[] = [];
  for (const [roastStyle, level] of STYLES)
    for (const brew of ["filter", "espresso"] as const)
      for (const process of ["washed", "natural"] as const)
        for (const [varietyId, altitudeM] of VARIETY_CASES)
          cases.push({
            name: `${roastStyle}/${brew}/${process}/${varietyId}`,
            intent: { ...defaultIntent(), roastStyle, level, brew, process, varietyId, altitudeM },
          });

  it("computes a Nordic reference dose once", () => {
    const base = parseKpro(BASELINE_KPRO, "b.kpro");
    const poly = expandCurve(base.roast);
    const ref = lightDoseRef();
    expect(ref).toBeGreaterThan(90);
    expect(ref).toBeLessThan(200);
    expect(lightDoseRef()).toBe(ref);
    // Hotter or longer means more dose; below 150 °C counts nothing.
    expect(thermalDose(poly, 100)).toBe(0);
    expect(thermalDose(poly, 500)).toBeGreaterThan(ref);
  });

  it("keeps the design RoR declining and free of jumps; pins hit; light dev RoR and dose bounded", () => {
    for (const { name, intent } of cases) {
      const g = generateProfile(intent);
      const poly = g.roastPoly;
      const tDrop = g.totalTime;
      let prev: number | null = null;
      for (let t = 45; t <= tDrop - 2; t += 2) {
        const r = rorAt(poly, t);
        if (prev != null) {
          expect(Math.abs(r - prev), `${name} jump @${t}s`).toBeLessThanOrEqual(1.0);
          if (t >= 60) expect(r - prev, `${name} rise @${t}s`).toBeLessThanOrEqual(0.3);
        }
        prev = r;
      }
      const t0 = poly[0].t;
      expect(valueAtTime(poly, t0 + g.dryTime) ?? 0, `${name} yellow`).toBeCloseTo(150, 0);
      expect(Math.abs((timeAtValue(poly, 150) ?? 0) - (t0 + g.dryTime))).toBeLessThan(0.5);
      expect(valueAtTime(poly, g.firstCrackTime) ?? 0, `${name} FC`).toBeGreaterThan(g.firstCrackTemp - 0.5);
      expect(valueAtTime(poly, g.firstCrackTime) ?? 0).toBeLessThan(g.firstCrackTemp + 0.5);
      const dropTemp = valueAtTime(poly, tDrop) ?? 0;
      const levelTemp = levelToTemp(g.profile.roastLevels, Number(g.profile.raw.recommended_level)) ?? 0;
      expect(Math.abs(dropTemp - levelTemp), `${name} drop`).toBeLessThan(0.5);
      if (intent.roastStyle === "light") {
        const devRor = ((dropTemp - g.firstCrackTemp) / g.devTime) * 60;
        expect(devRor, `${name} dev RoR`).toBeGreaterThanOrEqual(5 - 0.05);
        expect(g.doseRatio, `${name} dose`).toBeLessThanOrEqual(1.15);
        expect(g.devTime).toBeGreaterThanOrEqual(29.5);
      }
      if (intent.roastStyle !== "light") {
        // KAF-17: medium/dark hold the dev RoR floor on the finished curve, unless the drop sits
        // under 5 °C above crack even at the minimum development.
        const devRor = ((dropTemp - g.firstCrackTemp) / g.devTime) * 60;
        const unreachable = dropTemp - g.firstCrackTemp < (5 * MIN_DEVELOPMENT_S) / 60 + 0.05;
        if (!unreachable) expect(devRor, `${name} dev RoR`).toBeGreaterThanOrEqual(5 - 0.05);
        expect(g.devTime, `${name} dev time`).toBeGreaterThanOrEqual(MIN_DEVELOPMENT_S - 0.5);
        // The drop rises (level follows) so the style minimum (75 s medium, 90 s dark) fits the floor;
        // medium stops at 213.8 °C and then reports devShortened instead.
        if (intent.roastStyle === "medium") expect(dropTemp, `${name} medium drop cap`).toBeLessThanOrEqual(213.8 + 0.5);
        expect(Number(g.profile.raw.recommended_level)).toBeLessThanOrEqual(5.9);
        if (!g.devShortened) expect(g.devTime, `${name} style min dev`).toBeGreaterThanOrEqual(minDevForStyle(intent.roastStyle) - 0.5);
        // DTR stays under the 27 % ceiling; below the 15 % floor only because the RoR floor binds.
        expect(g.dtr, `${name} DTR`).toBeLessThanOrEqual(0.27 + 1e-6);
        if (g.dtr < 0.15 - 1e-6) expect(devRor >= 5 - 0.05 || unreachable, `${name} low DTR`).toBe(true);
      }
      expect(g.thermalDose).toBeGreaterThan(0);
      expect(g.doseRatio).toBeCloseTo(g.thermalDose / lightDoseRef(), 6);
    }
  });

  it("slows down through crack for low-density and early-crack light lots (thermal runaway regression)", () => {
    const flavorSets: RoastIntent["flavors"][] = [[], [{ id: "fruity", weight: 1 }, { id: "floral", weight: 1 }]];
    const lots: { name: string; intent: RoastIntent }[] = [];
    for (const flavors of flavorSets) {
      const base = { ...defaultIntent(), altitudeM: 2200, moisture: 10.8, brew: "filter" as const, process: "washed" as const, roastStyle: "light" as const, flavors };
      const tag = flavors.length ? "flavored" : "plain";
      for (const varietyId of ["pink-bourbon", "castillo", "sl28"])
        for (const densityGL of [580, 606, 640, 680])
          lots.push({ name: `${varietyId} ${densityGL} g/L ${tag}`, intent: { ...base, varietyId, autoDensity: false, densityGL } });
      for (const expectFc of [196.5, 199, 203]) lots.push({ name: `measured FC ${expectFc} ${tag}`, intent: { ...base, varietyId: "pink-bourbon", expectFc } });
    }
    for (const { name, intent } of lots) {
      const g = generateProfile(intent);
      const fc = g.firstCrackTime;
      let low = Infinity;
      for (let t = fc - 45; t <= g.totalTime - 2; t += 2) {
        const r = rorAt(g.roastPoly, t);
        expect(r, `${name} RoR @${t.toFixed(0)}s`).toBeLessThanOrEqual(20);
        expect(r - low, `${name} rises @${t.toFixed(0)}s`).toBeLessThanOrEqual(0.3);
        low = Math.min(low, r);
      }
      const drop = valueAtTime(g.roastPoly, g.totalTime) ?? 0;
      expect(((drop - g.firstCrackTemp) / (g.totalTime - fc)) * 60, `${name} dev RoR`).toBeLessThanOrEqual(11);
    }
  }, 30_000);

  it("does not stall development: default light Colombian develops at ≥ 5 °C/min", () => {
    const g = generateProfile(defaultIntent());
    expect(g.dtr).toBeGreaterThan(0.06);
    expect(g.dtr).toBeLessThan(0.16);
    expect(g.doseRatio).toBeLessThanOrEqual(1.15);
    expect(g.totalTime).toBeLessThan(7 * 60);
  });

  const maxJump = (poly: { t: number; v: number }[], tDrop: number): number => {
    let prev: number | null = null;
    let max = 0;
    for (let t = 45; t <= tDrop - 2; t += 2) {
      const r = rorAt(poly, t);
      if (prev != null) max = Math.max(max, Math.abs(r - prev));
      prev = r;
    }
    return max;
  };

  it("keeps T monotone and drop ≥ FC + 2.5 °C (light) for a measured crack just under the drop", () => {
    for (const [roastStyle, level] of STYLES) {
      const dropAt = levelToTemp(parseKpro(BASELINE_KPRO, "b.kpro").roastLevels, level) ?? 209;
      for (const off of [0, 0.5, 1, 2]) {
        const g = generateProfile({ ...defaultIntent(), roastStyle, level, expectFc: dropAt - off });
        for (let i = 1; i < g.roastPoly.length; i++) {
          expect(g.roastPoly[i].v, `${roastStyle} drop-${off} T falls @${g.roastPoly[i].t}`).toBeGreaterThanOrEqual(g.roastPoly[i - 1].v - 1e-6);
        }
        if (roastStyle === "light") {
          const drop = levelToTemp(g.profile.roastLevels, Number(g.profile.raw.recommended_level)) ?? 0;
          expect(drop, `light drop-${off}`).toBeGreaterThanOrEqual(g.firstCrackTemp + 2.5 - 0.05);
        }
      }
    }
  });

  it("has no RoR rise after crack on dense-poor / low-altitude light lots", () => {
    const intents: RoastIntent[] = [
      { ...defaultIntent(), autoDensity: false, densityGL: 560 },
      { ...defaultIntent(), altitudeM: 600 },
    ];
    for (const intent of intents) {
      const g = generateProfile(intent);
      let prev: number | null = null;
      for (let t = g.firstCrackTime; t <= g.totalTime - 2; t += 2) {
        const r = rorAt(g.roastPoly, t);
        if (prev != null) expect(r - prev, `rise @${t}`).toBeLessThanOrEqual(0.3);
        prev = r;
      }
    }
  });

  it("keeps every Bézier handle ≥ 12 s from its anchor on light curves", () => {
    for (const intent of [defaultIntent(), { ...defaultIntent(), varietyId: "gesha" }, { ...defaultIntent(), altitudeM: 600 }]) {
      const g = generateProfile(intent);
      for (const seg of g.profile.roast.segments) {
        expect(seg.cp1.t - seg.start.t).toBeGreaterThanOrEqual(12 - 1e-6);
        expect(seg.end.t - seg.cp2.t).toBeGreaterThanOrEqual(12 - 1e-6);
      }
    }
  });

  it("holds the jump limit and dose cap (or flags it) for every variety, washed, 1550 m, light", () => {
    for (const v of VARIETIES) {
      const g = generateProfile({ ...defaultIntent(), varietyId: v.id });
      expect(maxJump(g.roastPoly, g.totalTime), `${v.id} jump`).toBeLessThanOrEqual(1.0);
      expect(g.doseRatio <= 1.15 + 1e-6 || !g.doseCapMet, `${v.id} dose ${g.doseRatio.toFixed(2)}`).toBe(true);
    }
}, 30_000);
});
