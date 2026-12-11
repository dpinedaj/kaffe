import { beforeEach, describe, expect, it } from "vitest";
import {
  defaultWaterChoice,
  loadWaterChoice,
  queryWater,
  saveWaterChoice,
  waterLabelKey,
  withPick,
} from "./kitchenWater";

beforeEach(() => {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
});

describe("kitchen water", () => {
  it("maps the tap options as before and every recipe to 'recipe'", () => {
    const d = defaultWaterChoice();
    expect(queryWater(d)).toBe("unknown");
    expect(queryWater(withPick(d, "soft"))).toBe("soft");
    expect(queryWater(withPick(d, "hard"))).toBe("hard");
    for (const p of ["sca", "raoPerger", "hedrick", "custom"] as const) expect(queryWater(withPick(d, p))).toBe("recipe");
  });
  it("a preset loads its target; custom keeps the numbers", () => {
    const sca = withPick(defaultWaterChoice(), "sca");
    expect([sca.gh, sca.kh, sca.caShare]).toEqual([68, 40, 1]);
    const custom = withPick({ ...sca, gh: 120, kh: 30 }, "custom");
    expect([custom.gh, custom.kh]).toEqual([120, 30]);
  });
  it("round-trips through storage, including custom values", () => {
    const c = { ...withPick(defaultWaterChoice(), "custom"), gh: 75, kh: 33, caShare: 0.4, volumeL: 2.5, source: "bottles" as const };
    saveWaterChoice(c);
    expect(loadWaterChoice()).toEqual(c);
  });
  it("reads the old coarse choice", () => {
    localStorage.setItem("kaffe.brew.water", "recipe");
    expect(loadWaterChoice().pick).toBe("sca");
    localStorage.setItem("kaffe.brew.water", "hard");
    expect(loadWaterChoice().pick).toBe("hard");
    localStorage.setItem("kaffe.brew.water", "banana");
    expect(loadWaterChoice().pick).toBe("unknown");
  });
  it("ignores junk and clamps numbers", () => {
    localStorage.setItem("kaffe.brew.waterChoice", "{nope");
    expect(loadWaterChoice()).toEqual(defaultWaterChoice());
    localStorage.setItem("kaffe.brew.waterChoice", JSON.stringify({ pick: "sca", gh: -5, kh: "x" }));
    const c = loadWaterChoice();
    expect(c.pick).toBe("sca");
    expect(c.gh).toBe(0);
    expect(c.kh).toBe(defaultWaterChoice().kh);
  });
  it("names every option with an existing label key", () => {
    expect(waterLabelKey("hedrick")).toBe("water.preset.hedrick");
    expect(waterLabelKey("custom")).toBe("water.preset.custom");
    expect(waterLabelKey("soft")).toBe("water.soft");
  });
});
