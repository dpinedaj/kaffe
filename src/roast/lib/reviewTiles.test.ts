import { describe, expect, it } from "vitest";
import { plannedVsActual, reviewTiles } from "./reviewTiles";

const L = { fc: "FC", drop: "Drop", total: "Total", dtr: "DTR" };

describe("review tiles", () => {
  it("shows planned → actual with the delta", () => {
    const t = reviewTiles(
      { fcS: 326, dropC: 209, durationS: 392, dtr: 0.17 },
      { fcS: 341, dropC: 210.5, durationS: 400, dtr: 0.147 },
      L,
    );
    expect(t[0]).toEqual(["FC", "5:26 → 5:41 (+15 s)"]);
    expect(t[1][1]).toBe("209.0 °C → 210.5 °C (+1.5 °C)");
    expect(t[3][1]).toBe("17.0% → 14.7% (−2.3 pt)");
  });
  it("falls back to the single side and dashes", () => {
    expect(reviewTiles({ fcS: 326, dropC: null, durationS: 392, dtr: null }, null, L)[0][1]).toBe("5:26");
    expect(plannedVsActual(null, null, String, String)).toBe("—");
  });
});
