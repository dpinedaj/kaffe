import { describe, expect, it } from "vitest";
import { COLOUR_STYLES } from "../../shared/lib/theme";
import { chartTheme, fanTickLabel, paneLayout } from "./chartTheme";

describe("paneLayout", () => {
  it("splits 62/23/15 with 8px gaps and fills the height", () => {
    const p = paneLayout(10, 516, 8);
    expect(p).toHaveLength(3);
    expect(p[0].top).toBe(10);
    expect(p[0].height).toBeCloseTo(500 * 0.62, 5);
    expect(p[1].top).toBeCloseTo(p[0].top + p[0].height + 8, 5);
    expect(p[2].top + p[2].height).toBeCloseTo(10 + 516, 5);
  });
});

describe("chartTheme", () => {
  it("uses the calm palette and a brighter high-contrast variant", () => {
    expect(chartTheme(false, false).bean).toBe("#ffe3bd");
    expect(chartTheme(false, true).bean).toBe("#5e2a08");
    expect(chartTheme(false, true).ror).toBe("#e8893a");
    expect(chartTheme(true).beanW).toBeGreaterThan(chartTheme().beanW);
    expect(chartTheme(true, true).surface).toBe("#fff8ee");
  });
  it("has its own colours in every style, by day and night, with a high-contrast variant", () => {
    expect(chartTheme(false, false, "cherry").bean).toBe("#ffd3de");
    expect(chartTheme(false, true, "cherry").bean).toBe("#7d1034");
    expect(chartTheme(false, false, "green").bean).toBe("#6fe0b8");
    expect(chartTheme(false, true, "green").bean).toBe("#137a58");
    for (const style of COLOUR_STYLES)
      for (const light of [false, true]) {
        const high = chartTheme(true, light, style);
        expect(high.bean).not.toBe(chartTheme(false, light, style).bean);
        expect(high.surface).toBe(chartTheme(false, light, style).surface);
      }
  });
  it("formats fan ticks", () => {
    expect(fanTickLabel(14700)).toBe("14.7k");
    expect(fanTickLabel(16000)).toBe("16k");
  });
});

import { niceCeil, niceFloor, niceScale, niceStep } from "./chartTheme";

describe("nice scale", () => {
  it("rounds outward to nice steps", () => {
    expect(niceStep(160, 4)).toBe(40);
    expect(niceFloor(47, 10)).toBe(40);
    expect(niceCeil(212, 10)).toBe(220);
    expect(niceCeil(30, 10)).toBe(30);
  });
  it("builds a domain with ticks covering the data", () => {
    const s = niceScale(50, 212, 4);
    expect(s.min).toBeLessThanOrEqual(50);
    expect(s.max).toBeGreaterThanOrEqual(212);
    expect(s.ticks[0]).toBe(s.min);
    expect(s.ticks[s.ticks.length - 1]).toBe(s.max);
    expect(s.ticks.length).toBeLessThanOrEqual(7);
  });
  it("handles fan rpm and flat data", () => {
    expect(niceScale(13200, 14700, 2).ticks).toEqual([13000, 14000, 15000]);
    expect(niceScale(5, 5, 3).max).toBeGreaterThan(5);
  });
});

import { placeChips } from "./chartTheme";

describe("placeChips", () => {
  const o = { minX: 40, maxX: 400, withName: true };
  it("keeps a chip at its zone start", () => {
    expect(placeChips([{ x: 100, full: "+2 Zone 1", short: "+2" }], [], o)[0].x).toBe(100);
  });
  it("nudges past obstacles and other chips without overlap", () => {
    const out = placeChips(
      [
        { x: 100, full: "+2 Zone 1", short: "+2" },
        { x: 110, full: "−1 Zone 2", short: "−1" },
      ],
      [{ x0: 90, x1: 120 }],
      o,
    );
    expect(out).toHaveLength(2);
    expect(out[0].x).toBeGreaterThanOrEqual(124);
    expect(out[1].x).toBeGreaterThanOrEqual(out[0].x + out[0].w);
  });
  it("drops the name before the number", () => {
    const out = placeChips([{ x: 350, full: "+2 Zone name long", short: "+2" }], [], o);
    expect(out[0].text).toBe("+2");
  });
});
