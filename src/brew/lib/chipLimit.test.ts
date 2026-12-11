import { describe, expect, it } from "vitest";
import { limitChips } from "./chipLimit";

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
