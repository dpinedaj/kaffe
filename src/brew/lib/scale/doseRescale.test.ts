import { describe, expect, it } from "vitest";
import type { BrewStep } from "../brewCatalogue";
import { doseRescale, rescaleInRange, rescaleSteps } from "./doseRescale";

const p = (at: string, fromG: number, toG: number, kind: BrewStep["kind"] = "pour"): BrewStep => ({ at, title: "", detail: "", kind, fromG, toG, pourEndS: 30 });

describe("doseRescale", () => {
  it("keeps the ratio: 15 g / 250 g weighed at 16.2 g", () => {
    const r = doseRescale(15, 250, 16.2, "pour")!;
    expect(r.doseG).toBe(16.2);
    expect(r.waterG).toBe(270);
    expect(r.ratio).toBe(16.7);
    expect(r.factor).toBeCloseTo(1.08, 5);
    expect(r.warn).toBe(false);
  });
  it("warns beyond 10% either way, not at exactly 10%", () => {
    expect(doseRescale(15, 250, 16.6, "pour")!.warn).toBe(true);
    expect(doseRescale(15, 250, 13.2, "pour")!.warn).toBe(true);
    expect(doseRescale(20, 300, 22, "pour")!.warn).toBe(false);
  });
  it("ignores a stray reading", () => {
    expect(doseRescale(15, 250, 0.4, "pour")).toBeNull();
    expect(doseRescale(0, 250, 15, "pour")).toBeNull();
    expect(doseRescale(15, 250, Number.NaN, "pour")).toBeNull();
  });
  it("refuses factors outside 0.5-2 (wrong reading or wrong recipe)", () => {
    expect(doseRescale(15, 250, 7.4, "pour")).toBeNull();
    expect(doseRescale(15, 250, 30.5, "pour")).toBeNull();
    expect(doseRescale(15, 250, 7.5, "pour")).not.toBeNull();
    expect(doseRescale(15, 250, 30, "pour")).not.toBeNull();
    expect(rescaleInRange(15, 45)).toBe(false);
    expect(rescaleInRange(15, 16)).toBe(true);
  });
  it("pour-over: whole-gram targets, each pour still starts where the last ended", () => {
    const steps = [p("0:00", 0, 45, "bloom"), p("0:45", 45, 150), p("1:15", 150, 250)];
    const out = rescaleSteps(steps, 16.2 / 15, "pour");
    expect(out.map((s) => s.toG)).toEqual([49, 162, 270]);
    expect(out.map((s) => s.fromG)).toEqual([0, 49, 162]);
    expect(out[1].pourEndS).toBe(30);
  });
  it("immersion / hybrid: the fill targets scale too (AeroPress-style 15 g / 225 g at 18 g)", () => {
    const steps = [p("0:00", 0, 50, "bloom"), p("0:30", 50, 225)];
    const out = rescaleSteps(steps, 18 / 15, "hybrid");
    expect(out.map((s) => s.toG)).toEqual([60, 270]);
    expect(rescaleSteps(steps, 1.2, "immersion").map((s) => s.toG)).toEqual([60, 270]);
  });
  it("espresso: yield targets keep a tenth of a gram", () => {
    const steps = [p("0:00", 0, 36)];
    expect(rescaleSteps(steps, 18.4 / 18, "pressure")[0].toG).toBe(36.8);
    const r = doseRescale(18, 36, 18.4, "pressure")!;
    expect(r.waterG).toBe(36.8);
    expect(r.ratio).toBe(2);
  });
  it("leaves steps without a scale target alone, and a factor of 1 returns the same array", () => {
    const steps: BrewStep[] = [{ at: "2:00", title: "", detail: "", kind: "stir" }, p("0:00", 0, 100)];
    expect(rescaleSteps(steps, 1, "pour")).toBe(steps);
    expect(rescaleSteps(steps, 1.5, "pour")[0]).toBe(steps[0]);
  });
});
