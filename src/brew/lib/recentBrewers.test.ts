import { describe, expect, it } from "vitest";
import { STRIP_SIZE, stripBrewers, withRecentBrewer } from "./recentBrewers";

describe("brewer strip", () => {
  it("lists the everyday brewers when nothing was picked yet", () => {
    expect(stripBrewers([], "v60")).toEqual(["v60", "kalita", "chemex", "aeropress", "frenchpress", "switch", "clever", "moka"]);
  });
  it("puts recent brewers first and keeps the size", () => {
    const s = stripBrewers(["siphon", "orea"], "siphon");
    expect(s.slice(0, 2)).toEqual(["siphon", "orea"]);
    expect(s).toHaveLength(STRIP_SIZE);
    expect(new Set(s).size).toBe(STRIP_SIZE);
  });
  it("always shows the selected brewer", () => {
    expect(stripBrewers([], "espresso")[0]).toBe("espresso");
    expect(stripBrewers([], "espresso")).toHaveLength(STRIP_SIZE);
  });
  it("moves a brewer picked from the full list to the front, and leaves strip picks alone", () => {
    expect(withRecentBrewer([], "siphon", "v60")).toEqual(["siphon"]);
    expect(withRecentBrewer(["siphon"], "kalita", "v60")).toEqual(["siphon"]);
    expect(withRecentBrewer(["siphon"], "orea", "v60")).toEqual(["orea", "siphon"]);
  });
});
