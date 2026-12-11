import { describe, expect, it } from "vitest";
import { fitChips, limitChips } from "./chipLimit";

const tab = (key: string) => ({ key });
const div = (key: string) => ({ key, divider: key });

describe("limitChips", () => {
  it("returns everything at or under the limit", () => {
    const items = [tab("a"), tab("b")];
    expect(limitChips(items, 2)).toBe(items);
  });
  it("cuts to max and keeps the selected chip", () => {
    const items = ["a", "b", "c", "d"].map(tab);
    expect(limitChips(items, 2).map((i) => i.key)).toEqual(["a", "b"]);
    expect(limitChips(items, 2, "d").map((i) => i.key)).toEqual(["a", "d"]);
  });
  it("drops dividers with no chip after them", () => {
    const items = [div("x"), tab("a"), tab("b"), div("y"), tab("c")];
    expect(limitChips(items, 2).map((i) => i.key)).toEqual(["x", "a", "b"]);
  });
});

describe("fitChips", () => {
  it("shows everything when it fits", () => {
    expect(fitChips([50, 50, 50], 200, 8, 60)).toEqual({ shown: [0, 1, 2], cut: false });
  });
  it("reserves room for the All chip", () => {
    expect(fitChips([60, 60, 60, 60], 250, 8, 60)).toEqual({ shown: [0, 1], cut: true });
  });
  it("keeps the selected chip visible", () => {
    const r = fitChips([60, 60, 60, 60], 250, 8, 60, 3);
    expect(r.shown).toEqual([0, 3]);
    expect(r.cut).toBe(true);
  });
});
