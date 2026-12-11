import { describe, expect, it } from "vitest";
import type { BrewStep } from "../brewCatalogue";
import { retarget } from "./pourCoach";
import { isSlowPour } from "../pourRate";

const p = (at: string, fromG: number, toG: number, kind: BrewStep["kind"] = "pour"): BrewStep => ({ at, title: "", detail: "", kind, fromG, toG, pourEndS: 20 });
// 0 -> 50 (bloom), 50 -> 150, 150 -> 250
const steps = [p("0:00", 0, 50, "bloom"), p("0:45", 50, 150), p("1:15", 150, 250), { at: "2:30", title: "", detail: "", kind: "remove" } as BrewStep];

describe("retarget", () => {
  it("within tolerance: nothing to suggest", () => {
    const r = retarget(steps, 1, 155);
    expect(r.kind).toBe("ok");
    expect(r.steps).toBe(steps);
  });
  it("overshoot: the remaining pours shrink, the total stays", () => {
    const r = retarget(steps, 1, 165); // 15 g over (tolerance 8)
    expect(r.kind).toBe("overshoot");
    expect(r.deltaG).toBe(15);
    expect(r.steps[2]).toMatchObject({ fromG: 165, toG: 250 });
    expect(r.steps[1]).toBe(steps[1]);
    expect(steps[2].fromG).toBe(150); // input untouched
  });
  it("undershoot: the remaining pours grow, the total stays", () => {
    const r = retarget(steps, 0, 30); // 20 g short of the bloom
    expect(r.kind).toBe("undershoot");
    expect(r.steps[1].fromG).toBe(30);
    expect(r.steps[2].toG).toBe(250);
    expect(r.steps[1].toG).toBe(Math.round(30 + 100 * (220 / 200)));
    expect(r.steps[2].fromG).toBe(r.steps[1].toG);
  });
  it("last pour: no later pour to re-aim", () => {
    const r = retarget(steps, 2, 270);
    expect(r.kind).toBe("last");
    expect(r.steps).toBe(steps);
  });
  it("overshoot beyond the total: no shift offered", () => {
    const r = retarget(steps, 1, 260);
    expect(r.kind).toBe("beyondTotal");
    expect(r.steps).toBe(steps);
    expect(r.totalG).toBe(250);
  });
  it("tolerance is 6% on big pours", () => {
    const big = [p("0:00", 0, 300), p("1:00", 300, 500)];
    expect(retarget(big, 0, 316).kind).toBe("ok"); // tolerance 18
    expect(retarget(big, 0, 322).kind).toBe("overshoot");
  });
});

describe("isSlowPour", () => {
  it("is slow under half the target rate after the grace period", () => {
    expect(isSlowPour(1.5, 4, 5)).toBe(true);
    expect(isSlowPour(2, 4, 5)).toBe(false);
    expect(isSlowPour(0, 4, 1)).toBe(false);
    expect(isSlowPour(0, 0, 10)).toBe(false);
  });
});
