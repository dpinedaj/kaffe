import { beforeEach, describe, expect, it } from "vitest";
import { resolveGrindSetting } from "./grinders";
import { BALANCES, STRENGTHS, tasteTips } from "./taste";
import { loadTastes, saveTaste, tastesForLot, type TasteBalance, type TasteEntry, type TasteStrength } from "../../shared/lib/tasteLog";

describe("taste tips", () => {
  const recipe = { grind: "medium" as const, ratioN: 16, method: "v60" as const };
  const setting = resolveGrindSetting("timemore-c3s-pro", "v60", "medium");

  it("names the click to go to on the kitchen grinder", () => {
    expect(tasteTips("sour", "right", { ...recipe, setting })[0]).toEqual({
      key: "taste.tip.finer",
      vars: { grind: "medium-fine", setting: "14", from: "15", clicks: 1 },
    });
    expect(tasteTips("bitter", "right", { ...recipe, setting })[0]?.vars).toMatchObject({ setting: "16", from: "15" });
  });

  it("falls back to the grind word without a grinder", () => {
    expect(tasteTips("sour", "right", recipe)[0]).toEqual({ key: "taste.tip.finer", vars: { grind: "medium-fine" } });
  });
});

describe("taste advice by cup check", () => {
  const recipe = { grind: "medium" as const, ratioN: 16, method: "v60" as const };
  const keys = (b: TasteBalance, s: TasteStrength, r: Parameters<typeof tasteTips>[2] = recipe) =>
    tasteTips(b, s, r).map((t) => t.key);

  it("gives the documented direction for every sour/balanced/bitter x weak/right/strong cell", () => {
    const expected: Record<TasteBalance, Record<TasteStrength, string[]>> = {
      sour: {
        weak: ["taste.tip.finer", "taste.tip.stronger"],
        right: ["taste.tip.finer"],
        strong: ["taste.tip.finer", "taste.tip.weaker"],
      },
      balanced: { weak: ["taste.tip.stronger"], right: ["taste.tip.keep"], strong: ["taste.tip.weaker"] },
      bitter: {
        weak: ["taste.tip.coarser", "taste.tip.stronger"],
        right: ["taste.tip.coarser"],
        strong: ["taste.tip.coarser", "taste.tip.weaker"],
      },
    };
    for (const b of BALANCES) for (const s of STRENGTHS) expect(keys(b, s)).toEqual(expected[b][s]);
  });

  it("tightens the ratio when weak and loosens it when strong (filter 7%)", () => {
    expect(tasteTips("balanced", "weak", recipe)[0].vars).toEqual({ ratio: "1:14.9" });
    expect(tasteTips("balanced", "strong", recipe)[0].vars).toEqual({ ratio: "1:17.1" });
  });

  it("moves espresso ratios by 10%", () => {
    const shot = { grind: "fine" as const, ratioN: 2, method: "espresso" as const };
    expect(tasteTips("balanced", "weak", shot)[0].vars).toEqual({ ratio: "1:1.8" });
    expect(tasteTips("balanced", "strong", shot)[0].vars).toEqual({ ratio: "1:2.2" });
  });

  it("never steps the grind past the ends of the scale", () => {
    expect(tasteTips("sour", "right", { ...recipe, grind: "fine" })[0].vars).toMatchObject({ grind: "fine" });
    expect(tasteTips("bitter", "right", { ...recipe, grind: "coarse" })[0].vars).toMatchObject({ grind: "coarse" });
  });
});

describe("taste log storage", () => {
  const entry = (lot: string, at = "2026-01-01"): TasteEntry => ({
    at,
    lot,
    method: "v60",
    balance: "balanced",
    strength: "right",
  });
  beforeEach(() => {
    const data = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  });

  it("saves newest first, filters by lot and caps at 120", () => {
    saveTaste(entry("a"));
    saveTaste(entry("b"));
    expect(loadTastes().map((e) => e.lot)).toEqual(["b", "a"]);
    expect(tastesForLot("a")).toHaveLength(1);
    for (let i = 0; i < 130; i++) saveTaste(entry("x"));
    expect(loadTastes()).toHaveLength(120);
  });

  it("ignores corrupt data and incomplete entries", () => {
    localStorage.setItem("kaffe.taste.v1", "{oops");
    expect(loadTastes()).toEqual([]);
    localStorage.setItem("kaffe.taste.v1", JSON.stringify([entry("a"), { lot: "" }, null]));
    expect(loadTastes()).toHaveLength(1);
    localStorage.setItem("kaffe.taste.v1", JSON.stringify({}));
    expect(loadTastes()).toEqual([]);
  });

  it("returns empty without localStorage", () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(loadTastes()).toEqual([]);
    expect(() => saveTaste(entry("a"))).not.toThrow();
  });
});
