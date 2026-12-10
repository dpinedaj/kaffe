import { describe, expect, it } from "vitest";
import { BREW_METHODS, INSTANT_KINDS, techniquesFor, type BrewStep } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import { formatRate, pourRate } from "./pourRate";

const pour = (over: Partial<BrewStep>): BrewStep => ({ at: "0:00", title: "p", detail: "", kind: "pour", fromG: 0, toG: 50, pourEndS: 10, ...over });

describe("pour rate target", () => {
  it("is grams over the pour window, rounded to 0.5 ml/s", () => {
    expect(pourRate(pour({ toG: 50, pourEndS: 10 }), "pour")).toEqual({ mlPerS: 5, windowS: 10 });
    expect(pourRate(pour({ at: "0:45", fromG: 50, toG: 120, pourEndS: 60 }), "pour")).toEqual({ mlPerS: 4.5, windowS: 15 });
    expect(pourRate(pour({ toG: 50, pourEndS: 30 }), "pour")?.mlPerS).toBe(1.5);
    expect(pourRate(pour({ toG: 3, pourEndS: 30 }), "pour")?.mlPerS).toBe(0.5);
  });

  it("applies to bloom steps and hybrid methods", () => {
    expect(pourRate(pour({ kind: "bloom", toG: 45, pourEndS: 15 }), "pour")?.mlPerS).toBe(3);
    expect(pourRate(pour({}), "hybrid")).not.toBeNull();
  });

  it("is hidden where it does not apply", () => {
    for (const family of ["immersion", "cold", "pressure", "cupping"] as const) expect(pourRate(pour({}), family), family).toBeNull();
    expect(pourRate(pour({ kind: "open" }), "pour")).toBeNull();
    expect(pourRate(pour({ kind: undefined }), "pour")).toBeNull();
    expect(pourRate(pour({ pourEndS: undefined }), "pour")).toBeNull();
    expect(pourRate(pour({ at: "Prep" }), "pour")).toBeNull();
    expect(pourRate(pour({ toG: 0 }), "pour")).toBeNull();
  });

  it("formats whole and half values", () => {
    expect(formatRate(5)).toBe("5");
    expect(formatRate(2.5)).toBe("2.5");
  });

  it("gives every pour step of a pour-family recipe a sane rate, and none to other families", () => {
    let seen = 0;
    for (const m of BREW_METHODS) {
      for (const technique of [undefined, ...techniquesFor(m.id).map((t) => t.id)]) {
        const card = recommendBrew({ method: m.id, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 16, technique, locale: "en" });
        for (const step of card.steps) {
          const rate = pourRate(step, m.family);
          const where = `${m.id}/${technique ?? "default"} ${step.at} ${step.title}`;
          if (m.family === "immersion" || m.family === "cold" || m.family === "pressure" || m.family === "cupping") {
            expect(rate, where).toBeNull();
            continue;
          }
          if (step.kind && INSTANT_KINDS.includes(step.kind)) expect(rate, where).toBeNull();
          if (rate) {
            seen++;
            expect(rate.mlPerS, where).toBeGreaterThanOrEqual(0.5);
            expect(rate.mlPerS, where).toBeLessThanOrEqual(10);
            expect((rate.mlPerS * 2) % 1, where).toBe(0);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(50);
  });

  it("stays near the 5 g/s heuristic for a default V60 pour", () => {
    const card = recommendBrew({ method: "v60", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 16, technique: "hoffmann", locale: "en" });
    const main = card.steps.find((s) => s.title === "Main pour")!;
    expect(pourRate(main, "pour")?.mlPerS).toBeGreaterThan(1);
  });
});
