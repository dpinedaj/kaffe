import { describe, expect, it } from "vitest";
import { recommendBrew, brewerFitG, MIN_CONCENTRATE_RATIO } from "./brewRecommend";
import { BREWER_SIZES, brewerMlOf, defaultBrewerChoice, hasCapacity } from "./brewerSizes";
import type { BrewMethod } from "./brewCatalogue";

const base = { roastStyle: "medium", drinkPlan: "rest", daysSinceRoast: 5, kitchenAltitudeM: 0 } as const;

function pour(method: BrewMethod, extra: Record<string, unknown> = {}) {
  return recommendBrew({ method, ...base, ...extra } as Parameters<typeof recommendBrew>[0]);
}

describe("brewer size", () => {
  it("lists the sized brewers and defaults only the AeroPress", () => {
    expect(Object.keys(BREWER_SIZES).sort()).toEqual(["aeropress", "clever", "frenchpress", "siphon", "switch"]);
    expect(hasCapacity("v60")).toBe(false);
    expect(brewerMlOf("aeropress", defaultBrewerChoice("aeropress"))).toBe(295);
    expect(brewerMlOf("frenchpress", defaultBrewerChoice("frenchpress"))).toBeUndefined();
    expect(brewerMlOf("frenchpress", { kind: "custom", ml: 50 })).toBe(100);
    expect(brewerMlOf("frenchpress", { kind: "custom", ml: 9999 })).toBe(3000);
  });

  it("no limit leaves the recipe unchanged", () => {
    const a = pour("aeropress", { coffeeG: 20, ratio: 15 });
    const b = pour("aeropress", { coffeeG: 20, ratio: 15, brewerMl: undefined });
    expect(b).toEqual(a);
    expect(a.capacity).toBeUndefined();
  });

  it("AeroPress Original with a 350 ml cup brews a concentrate and keeps the cup", () => {
    const cup = pour("aeropress", { technique: "standard", coffeeG: 23, ratio: 15.2 });
    expect(cup.waterG + (cup.bypassG ?? 0)).toBe(cup.cupG);
    const r = pour("aeropress", { technique: "standard", coffeeG: 23, ratio: 15.2, brewerMl: 295 });
    expect(r.coffeeG).toBe(23);
    expect(r.waterG).toBe(brewerFitG(295, 23));
    expect(r.bypassG).toBe(cup.cupG - r.waterG);
    expect(r.cupG).toBe(cup.cupG);
    expect(r.waterG / r.coffeeG).toBeGreaterThanOrEqual(MIN_CONCENTRATE_RATIO);
    expect(r.capacity).toMatchObject({ brewerMl: 295, concentrated: true, rounds: 1 });
    expect(r.why.some((w) => /295 ml/.test(w))).toBe(true);
    const top = r.steps.find((s) => s.title === "Top up");
    expect(top?.kind).toBe("pour");
    expect(top?.toG).toBe(r.bypassG);
    expect(top?.pourEndS).toBeGreaterThan(0);
  });

  it("French press 350 ml brewer with a 500 ml cup brews a concentrate", () => {
    const r = pour("frenchpress", { coffeeG: 30, ratio: 16.7, brewerMl: 350 });
    expect(r.capacity?.concentrated).toBe(true);
    expect(r.waterG).toBe(brewerFitG(350, 30));
    expect(r.waterG + (r.bypassG ?? 0)).toBe(r.cupG);
    expect(r.steps.some((s) => s.title === "Top up")).toBe(true);
    expect(r.waterG + r.coffeeG).toBeLessThanOrEqual(350);
  });

  it("a recipe that fits keeps its numbers and gets no top-up", () => {
    const r = pour("frenchpress", { coffeeG: 15, ratio: 15, brewerMl: 1000 });
    expect(r.bypassG).toBeUndefined();
    expect(r.capacity).toMatchObject({ concentrated: false, rounds: 1 });
    expect(r.steps.some((s) => s.title === "Top up")).toBe(false);
  });

  it("a huge batch is split into rounds that each fit at 1:5 or looser", () => {
    const r = pour("aeropress", { technique: "standard", coffeeG: 80, ratio: 15, brewerMl: 237 });
    expect(r.capacity!.rounds).toBeGreaterThan(1);
    expect(r.waterG / r.coffeeG).toBeGreaterThanOrEqual(MIN_CONCENTRATE_RATIO);
    expect(r.waterG + r.coffeeG).toBeLessThanOrEqual(237);
    expect(r.warnings.some((w) => /rounds/.test(w))).toBe(true);
  });

  it("keeps the brew ratio at 1:5 or looser for every sized method and size", () => {
    for (const [method, sizes] of Object.entries(BREWER_SIZES)) {
      for (const s of sizes!) {
        for (const coffeeG of [12, 20, 35, 60]) {
          const r = pour(method as BrewMethod, { coffeeG, ratio: 16, brewerMl: s.ml });
          expect(r.waterG / r.coffeeG, `${method} ${s.ml} ${coffeeG}`).toBeGreaterThanOrEqual(MIN_CONCENTRATE_RATIO);
          expect(r.waterG + r.coffeeG).toBeLessThanOrEqual(s.ml);
        }
      }
    }
  });
});
