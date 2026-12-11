import { describe, expect, it } from "vitest";
import { liveAxisMax } from "./LiveChart";

describe("liveAxisMax", () => {
  it("never goes under a minute", () => {
    expect(liveAxisMax(null, [], null)).toBe(60);
  });
  it("covers the plan end and the curve", () => {
    const plan = { yellowS: 150, fcS: 400, fcTemp: 200, endS: 480, targetDtr: 0.2 };
    expect(liveAxisMax(plan, [{ t: 0, v: 50 }, { t: 500, v: 210 }], null)).toBe(500);
  });
  it("grows past the plan when the roast runs long", () => {
    const plan = { yellowS: null, fcS: null, fcTemp: null, endS: 300, targetDtr: null };
    expect(liveAxisMax(plan, [], 400)).toBe(405);
  });
});
