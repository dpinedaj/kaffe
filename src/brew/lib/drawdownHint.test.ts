import { describe, expect, it } from "vitest";
import { drawdownHint } from "./drawdownHint";
import { loadJournal, mergeJournal, type JournalEntry } from "./journal";

const brew = (over: Partial<JournalEntry> = {}, timeS = 165): JournalEntry => ({
  at: "2026-12-09T08:00:00Z",
  lot: "coffee:a",
  method: "v60",
  recipe: "V60",
  doseG: 15,
  waterG: 250,
  ratio: 16.7,
  grind: "medium",
  timeS,
  actual: { doseG: 15, waterG: 250, ratio: 16.7, timeS: 200, drawdownS: 90 },
  ...over,
});

describe("drawdownHint", () => {
  it("clearly long: coarser", () => {
    expect(drawdownHint([brew()])).toMatchObject({ direction: "coarser", actualS: 200, expectedS: 165 });
  });
  it("clearly short: finer", () => {
    expect(drawdownHint([brew({ actual: { doseG: 15, waterG: 250, ratio: 16.7, timeS: 120, drawdownS: 40 } })])?.direction).toBe("finer");
  });
  it("close to the recipe: no hint", () => {
    expect(drawdownHint([brew({ actual: { doseG: 15, waterG: 250, ratio: 16.7, timeS: 180, drawdownS: 60 } })])).toBeNull();
    // 25 s over a 90 s recipe is >20% and >20 s; 18 s over is under 20 s
    expect(drawdownHint([brew({ actual: { doseG: 15, waterG: 250, ratio: 16.7, timeS: 108, drawdownS: 40 } }, 90)])).toBeNull();
  });
  it("pour-over only: immersion, espresso, cold brew, hybrids and batch are ignored", () => {
    for (const method of ["frenchpress", "espresso", "coldbrew", "switch", "aeropress", "batch", "phin"] as const) {
      expect(drawdownHint([brew({ method })])).toBeNull();
    }
  });
  it("needs a scale-timed drawdown and a recipe time", () => {
    expect(drawdownHint([])).toBeNull();
    expect(drawdownHint([brew({ actual: undefined })])).toBeNull();
    expect(drawdownHint([brew({ actual: { doseG: 15, waterG: 250, ratio: 16.7, timeS: 200 } })])).toBeNull();
    expect(drawdownHint([brew({ timeS: undefined })])).toBeNull();
  });
});

describe("journal actual", () => {
  it("round-trips and old entries without it still load", () => {
    const { actual: _a, ...old } = brew();
    const { items } = mergeJournal([], [brew(), old, { ...brew({ at: "2026-12-08T08:00:00Z" }), actual: { doseG: "x" } }]);
    expect(items).toHaveLength(3);
    expect(items.find((e) => e.at === "2026-12-09T08:00:00Z" && e.actual)?.actual).toEqual({ doseG: 15, waterG: 250, ratio: 16.7, timeS: 200, drawdownS: 90 });
    expect(items.find((e) => e.at === "2026-12-08T08:00:00Z")?.actual).toBeUndefined();
    expect(loadJournal()).toEqual([]);
  });
});
