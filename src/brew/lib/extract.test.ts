import { describe, expect, it } from "vitest";
import {
  BRIX_TO_TDS,
  brixToTds,
  clipRatioLine,
  defaultYieldG,
  extractBasis,
  extractWindow,
  extractionYield,
  formatBrewRatio,
  nextCupPoint,
  nextGrind,
  plotRatio,
  ratioIsolines,
  readExtract,
  shiftBrew,
  snapEyToRatio,
  tdsFromInput,
  tdsFromPe,
} from "./extract";
import { resolveGrindSetting } from "./grinders";

const v60 = {
  method: "v60" as const,
  coffeeG: 15,
  waterG: 240,
  grind: "medium" as const,
  timeS: 165,
  kettleC: 96,
  boilC: 100,
  cappedByBoil: false,
};

describe("extract", () => {
  it("converts coffee Brix to TDS with the 0.85 factor", () => {
    expect(brixToTds(1.55)).toBeCloseTo(1.3175);
    expect(tdsFromInput("tds", 1.3)).toBe(1.3);
    expect(tdsFromInput("brix", 1.55)).toBeCloseTo(1.55 * BRIX_TO_TDS);
  });

  it("subtracts bed retention on filter and uses shot weight on espresso", () => {
    expect(defaultYieldG("v60", 15, 240)).toBe(210);
    expect(defaultYieldG("espresso", 18, 36)).toBe(36);
  });

  it("computes percent extraction from TDS and cup weight", () => {
    expect(extractionYield(1.3, 15, 210)).toBeCloseTo(18.2);
  });

  it("calls a mid-band V60 well extracted", () => {
    const out = readExtract("tds", 1.3, 210, v60);
    expect(out?.verdict).toBe("ok");
    expect(out?.eyBand).toBe("ok");
    expect(out?.tdsBand).toBe("ok");
    expect(out?.ey).toBeCloseTo(18.2);
  });

  it("flags sour-side extraction with grind, time, and a smaller-cup option", () => {
    const out = readExtract("tds", 1.05, 210, v60);
    expect(out?.verdict).toBe("under");
    expect(out?.tips[0]?.id).toBe("extract.tip.underKeep");
    expect(out?.tips[0]?.vars?.grind).toBe("medium-fine");
    expect(out?.tips[0]?.vars?.time).toBe("3:05");
    expect(out?.tips[0]?.vars?.cup).toBe(210);
    expect(out?.tips[0]?.vars?.ratio).toBe("1:16");
    expect(out?.tips.some((tip) => tip.id === "extract.tip.tighterCup")).toBe(true);
  });

  it("flags bitter-side extraction with grind, time, and a larger-cup option", () => {
    const out = readExtract("tds", 1.55, 220, v60);
    expect(out?.verdict).toBe("over");
    expect(out?.tips[0]?.id).toBe("extract.tip.overKeep");
    expect(out?.tips[0]?.vars?.grind).toBe("medium-coarse");
    expect(out?.tips.some((tip) => tip.id === "extract.tip.looserCup")).toBe(true);
  });

  it("steps grind one click and stops at the ends", () => {
    expect(nextGrind("medium", 1)).toBe("medium-fine");
    expect(nextGrind("fine", 1)).toBeUndefined();
    expect(nextGrind("coarse", -1)).toBeUndefined();
  });

  it("draws Lockhart ratio as TDS = PE / ratio", () => {
    expect(tdsFromPe(20, 16)).toBeCloseTo(1.25);
    const line = clipRatioLine(16, extractWindow("filter"));
    expect(line).toBeDefined();
    expect(line!.tds1).toBeCloseTo(line!.pe1 / 16);
    expect(line!.pe2).toBeGreaterThan(line!.pe1);
  });

  it("snaps a drag onto the ratio diagonal inside the window", () => {
    const window = extractWindow("filter");
    const on = snapEyToRatio(20, 16, window);
    expect(on.tds).toBeCloseTo(1.25);
    const high = snapEyToRatio(40, 16, window);
    expect(high.ey).toBeLessThanOrEqual(window.eyHi);
    expect(high.tds).toBeCloseTo(high.ey / 16);
  });

  it("places the next-cup ghost along the ratio when under-extracted", () => {
    const out = readExtract("tds", 1.05, 210, v60);
    expect(out).toBeDefined();
    const ratio = out!.ey / out!.tds;
    const ghost = nextCupPoint(out!, ratio);
    expect(ghost).toBeDefined();
    expect(ghost!.ey).toBeGreaterThan(out!.ey);
    expect(ghost!.tds / ghost!.ey).toBeCloseTo(out!.tds / out!.ey, 5);
  });

  it("formats brew ratio and a smaller next cup", () => {
    expect(formatBrewRatio(16)).toBe("1:16");
    expect(formatBrewRatio(15.5)).toBe("1:15.5");
    const next = shiftBrew(v60, -1);
    expect(next.ratio).toBe("1:15");
    expect(next.cup).toBe(195);
  });

  it("gives no next-cup advice when TDS or PE is off the chart", () => {
    const absurd = readExtract("tds", 100, 210, v60);
    expect(absurd?.verdict).toBe("out");
    expect(absurd?.inRange).toBe(false);
    expect(absurd?.tips).toEqual([]);
    const thin = readExtract("tds", 0.2, 210, v60);
    expect(thin?.verdict).toBe("out");
    expect(thin?.tips).toEqual([]);
    expect(nextCupPoint(absurd!, absurd!.ey / absurd!.tds)).toBeUndefined();
  });

  it("uses espresso TDS windows", () => {
    const shot = readExtract("tds", 9.5, 36, {
      method: "espresso",
      coffeeG: 18,
      waterG: 36,
      grind: "fine",
      timeS: 28,
      kettleC: 93,
    });
    expect(shot?.scale).toBe("espresso");
    expect(shot?.verdict).toBe("ok");
    expect(shot?.ey).toBeCloseTo(19);
  });
});

describe("phin chart scale", () => {
  const phin = { ...v60, method: "phin" as const, coffeeG: 16, waterG: 100, timeS: 330 };
  it("has its own window so a 1:6.25 cup plots inside the chart", () => {
    // 5% TDS in the 68 g cup is 21% PE: a good phin, not "off the chart".
    const r = readExtract("tds", 5, undefined, phin);
    expect(r?.scale).toBe("phin");
    expect(r?.inRange).toBe(true);
    expect(r?.verdict).toBe("ok");
    const w = r!.window!;
    expect(r!.tds).toBeGreaterThanOrEqual(w.tdsLo);
    expect(r!.tds).toBeLessThanOrEqual(w.tdsHi);
  });
  it("keeps its cup-ratio isolines inside the plot", () => {
    const w = extractWindow("phin");
    for (const r of ratioIsolines("phin")) {
      const mid = 20 / plotRatio("percolation", r);
      expect(mid).toBeLessThanOrEqual(w.tdsHi);
    }
    expect(20 / plotRatio("percolation", 6.25)).toBeGreaterThanOrEqual(w.tdsLo);
  });
});

describe("extraction basis per brew", () => {
  it("uses total water for immersion, the drained cup for percolation, and the shot for espresso", () => {
    expect(defaultYieldG("frenchpress", 30, 500)).toBe(500);
    expect(defaultYieldG("cupping", 8.25, 150)).toBe(150);
    expect(defaultYieldG("v60", 15, 250)).toBe(220);
    expect(defaultYieldG("espresso", 18, 40)).toBe(40);
    expect(defaultYieldG("aeropress", 15, 90, 75)).toBe(165);
    expect(defaultYieldG("v60", 15, 150, 100, "iced")).toBe(220);
  });

  it("reads a 21% French press as 21%, not ~18.5%", () => {
    const r = readExtract("tds", 1.26, undefined, {
      method: "frenchpress",
      coffeeG: 30,
      waterG: 500,
      grind: "medium",
      timeS: 540,
      kettleC: 96,
    });
    expect(r?.ey).toBeCloseTo(21, 1);
    expect(r?.assumedYield).toBe(false);
    expect(r?.tips.some((t) => t.id === "extract.tip.weighCup")).toBe(false);
  });

  it("puts the default reading on the highlighted poured-ratio line", () => {
    const recipe = { method: "v60" as const, coffeeG: 15, waterG: 240, grind: "medium" as const, timeS: 165, kettleC: 96 };
    const r = readExtract("tds", 1.3, undefined, recipe);
    expect(r).toBeDefined();
    expect(r!.ey / r!.tds).toBeCloseTo(plotRatio(extractBasis("v60"), 240 / 15), 5);
  });

  it("lets Rao aim past 22% and switches the strength box to ECBC", () => {
    const rao = extractWindow("filter", "sca", "rao");
    expect(rao.eyMax).toBe(24.5);
    const ecbc = extractWindow("filter", "ecbc");
    expect(ecbc.tdsMax).toBe(1.45);
    expect(extractWindow("filter").tdsHi).toBeGreaterThanOrEqual(1.8);
  });

  it("offers a hotter shot even when the kettle would boil low", () => {
    const r = readExtract("tds", 7.5, 40, {
      method: "espresso",
      coffeeG: 18,
      waterG: 40,
      grind: "fine",
      timeS: 28,
      kettleC: 92,
      boilC: 91.3,
      cappedByBoil: false,
    });
    expect(r?.tips.some((t) => t.id === "extract.tip.hotter")).toBe(true);
  });
});

describe("next-cup grind on the kitchen grinder", () => {
  const grindSetting = resolveGrindSetting("timemore-c3s-pro", "v60", "medium");

  it("names the click to go to for a sour cup", () => {
    const tip = readExtract("tds", 1.05, 210, { ...v60, grindSetting })?.tips[0];
    expect(tip?.vars).toMatchObject({ grind: "medium-fine", setting: "14", from: "15", clicks: 1 });
  });

  it("names the click to go to for a bitter cup", () => {
    const tip = readExtract("tds", 1.55, 220, { ...v60, grindSetting })?.tips[0];
    expect(tip?.vars).toMatchObject({ grind: "medium-coarse", setting: "16", from: "15", clicks: 1 });
  });

  it("keeps the grind word alone with no grinder set", () => {
    expect(readExtract("tds", 1.05, 210, v60)?.tips[0]?.vars?.setting).toBeUndefined();
  });
});

