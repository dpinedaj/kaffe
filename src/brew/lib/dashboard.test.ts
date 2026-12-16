import { describe, expect, it } from "vitest";
import { pourBars, weekStrip } from "./dashboard";

const step = (at: string, title: string, toG?: number) => ({ at, title, detail: "", toG });

describe("pourBars", () => {
  it("turns cumulative scale readings into one bar per pour", () => {
    const bars = pourBars([step("Prep", "Rinse"), step("0:00", "Bloom", 45), step("0:45", "Bloom 2", 90), step("1:30", "Pour", 251), step("2:30", "Serve")]);
    expect(bars.map((b) => [b.toG, b.deltaG])).toEqual([[45, 45], [90, 45], [251, 161]]);
  });
  it("skips steps that add no water and returns nothing without readings", () => {
    expect(pourBars([step("0:00", "Stir", 45), step("0:10", "Wait", 45)]).length).toBe(1);
    expect(pourBars([step("0:00", "Wait")])).toEqual([]);
  });
});

describe("weekStrip", () => {
  const now = new Date(2026, 11, 15, 10); // Tuesday
  it("starts on Monday and marks today", () => {
    const days = weekStrip([], now);
    expect(days).toHaveLength(7);
    expect(days[0].date.getDate()).toBe(14);
    expect(days.find((d) => d.today)?.date.getDate()).toBe(15);
  });
  it("counts brews per local day and ignores bad dates", () => {
    const days = weekStrip(
      [{ at: new Date(2026, 11, 15, 8).toISOString() }, { at: new Date(2026, 11, 15, 20).toISOString() }, { at: new Date(2026, 11, 14, 9).toISOString() }, { at: "nope" }],
      now,
    );
    expect(days.map((d) => d.count)).toEqual([1, 2, 0, 0, 0, 0, 0]);
  });
});
