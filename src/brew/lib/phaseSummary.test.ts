import { describe, expect, it } from "vitest";
import { clock, coffeeSummary, cupSummary, degrees, kitchenSummary, stepsSummary } from "./phaseSummary";

describe("phase summaries", () => {
  it("joins the coffee parts and skips what is missing", () => {
    expect(coffeeSummary({ name: "Ethiopia Guji", process: "washed", roast: "light" })).toBe("Ethiopia Guji · washed · light");
    expect(coffeeSummary({ process: "natural", roast: "medium" })).toBe("natural · medium");
    expect(coffeeSummary({})).toBe("");
    expect(coffeeSummary({ name: "Gesha", variety: "Gesha", process: "natural", roast: "light", days: 9 })).toBe("Gesha · Gesha · natural · light · 9 d");
  });
  it("leads the kitchen with grinder, dose and water", () => {
    // The dose is in Cup's summary, not repeated here.
    expect(kitchenSummary({ grinder: "Comandante", water: "water: not sure" })).toBe("Comandante · water: not sure");
    expect(kitchenSummary({ water: "w", altitudeM: 1800 })).toBe("w · 1800 m");
    expect(kitchenSummary({ altitudeM: 0 })).toBe("0 m");
  });
  it("labels the cup yield", () => {
    expect(cupSummary({ doseG: 18, ratio: "1:16", cupG: 271.6, cupWord: "in cup" })).toBe("18 g · 1:16 · 272 g in cup");
  });
  it("drops a trailing .0 from degrees", () => {
    expect(degrees(96)).toBe("96 °C");
    expect(degrees(96.04)).toBe("96 °C");
    expect(degrees(93.5)).toBe("93.5 °C");
  });
  it("formats steps and clock", () => {
    expect(clock(210)).toBe("3:30");
    expect(clock(65.4)).toBe("1:05");
    expect(stepsSummary(7, 210, "steps")).toBe("7 steps · 3:30");
  });
});
