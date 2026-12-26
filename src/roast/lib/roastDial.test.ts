import { describe, expect, it } from "vitest";
import { defaultIntent } from "./generate";
import { applyNextRoast, LEVEL_STEP, lotCount, lotRoasts, nextRoast, type LotRoast } from "./roastDial";
import type { RoastDevelopment, SavedProfile } from "../../shared/lib/storage";

const intent = defaultIntent();
let n = 0;
function saved(level: number, development?: RoastDevelopment, extra: Partial<SavedProfile> = {}): SavedProfile {
  n += 1;
  return {
    id: `r${n}`,
    name: `Roast ${n}`,
    favorite: false,
    createdAt: `2026-12-${String(n).padStart(2, "0")}T10:00:00.000Z`,
    kproText: `profile_short_name:R${n}\nrecommended_level:${level}\n`,
    intent,
    curveName: `R${n}`,
    development,
    ...extra,
  };
}
const log = (...rows: [number, RoastDevelopment?][]): LotRoast[] => rows.map(([level, development]) => ({ item: saved(level, development), level, development }));

describe("nextRoast", () => {
  it("waits for the first verdict", () => {
    expect(nextRoast([])).toBeUndefined();
    expect(nextRoast(log([1.6], [1.8]))).toBeUndefined();
  });

  it("under-developed raises the level one step, over-developed lowers it", () => {
    expect(nextRoast(log([1.6, "under"]))).toEqual({ kind: "up", from: 1.6, level: 1.9, bracketed: false });
    expect(LEVEL_STEP).toBe(0.3);
    expect(nextRoast(log([2.2, "over"]))).toEqual({ kind: "down", from: 2.2, level: 1.9, bracketed: false });
  });

  it("right keeps the last roast's level", () => {
    expect(nextRoast(log([1.6, "under"], [1.9, "right"]))).toEqual({ kind: "keep", level: 1.9 });
  });

  it("the newest verdict leads; unjudged roasts are skipped", () => {
    expect(nextRoast(log([1.6, "right"], [1.9, "over"], [2.4]))).toMatchObject({ kind: "down", from: 1.9 });
  });

  it("an opposite verdict on the far side brackets to the midpoint", () => {
    // Over at 2.2, then under at 1.6: the answer lies between, 1.9.
    expect(nextRoast(log([2.2, "over"], [1.6, "under"]))).toEqual({ kind: "up", from: 1.6, level: 1.9, bracketed: true });
    // Under at 1.6, then over at 2.0: back down to 1.8.
    expect(nextRoast(log([1.6, "under"], [2.0, "over"]))).toEqual({ kind: "down", from: 2, level: 1.8, bracketed: true });
  });

  it("an opposite verdict on the near side does not bracket", () => {
    // Over at 1.4 lies below an under at 1.6: no answer between them, step up as usual.
    expect(nextRoast(log([1.4, "over"], [1.6, "under"]))).toMatchObject({ kind: "up", level: 1.9, bracketed: false });
  });

  it("brackets one 0.1 step apart settle on the last roast", () => {
    expect(nextRoast(log([1.7, "over"], [1.6, "under"]))).toEqual({ kind: "keep", level: 1.6 });
  });

  it("stays inside the Nano's 0.1–5.9 levels", () => {
    expect(nextRoast(log([5.8, "under"]))).toMatchObject({ kind: "up", level: 5.9 });
    expect(nextRoast(log([5.9, "under"]))).toEqual({ kind: "keep", level: 5.9 });
    expect(nextRoast(log([0.2, "over"]))).toMatchObject({ kind: "down", level: 0.1 });
  });
});

describe("lotRoasts", () => {
  it("keeps the lot's roasts, oldest first, newest five, with the level from the .kpro", () => {
    const items = [1.0, 1.2, 1.4, 1.6, 1.8, 2.0].map((l) => saved(l, "under", { lotId: "lot-a" }));
    const other = saved(3.0, "over", { lotId: "lot-b" });
    const rows = lotRoasts([other, ...items].reverse(), intent, "lot-a");
    expect(rows.map((r) => r.level)).toEqual([1.2, 1.4, 1.6, 1.8, 2.0]);
  });

  it("size widens the list; lotCount counts every roast of the lot", () => {
    const items = [1.0, 1.2, 1.4, 1.6, 1.8, 2.0].map((l) => saved(l, "under", { lotId: "lot-a" }));
    expect(lotRoasts(items, intent, "lot-a", Infinity)).toHaveLength(6);
    expect(lotCount([...items, saved(3.0, "over", { lotId: "lot-b" })], intent, "lot-a")).toBe(6);
  });

  it("without a lot, matches origin, variety and process", () => {
    const same = saved(1.6, "right");
    const otherProcess = saved(1.6, "right", { intent: { ...intent, process: intent.process === "washed" ? "natural" : "washed" } });
    const withLot = saved(1.6, "right", { lotId: "lot-a" });
    expect(lotRoasts([same, otherProcess, withLot], intent).map((r) => r.item.id)).toEqual([same.id]);
  });

  it("an unreadable .kpro leaves the level unknown", () => {
    const bad = saved(1.6, "under", { kproText: "garbage" });
    expect(lotRoasts([bad], intent)[0].level).toBeUndefined();
    expect(nextRoast(lotRoasts([bad], intent))).toBeUndefined();
  });
});

describe("applyNextRoast", () => {
  it("locks the suggested level", () => {
    const next = applyNextRoast({ ...intent, autoLevel: true, level: 1.6 }, { kind: "up", from: 1.6, level: 1.9, bracketed: false });
    expect(next.autoLevel).toBe(false);
    expect(next.level).toBe(1.9);
  });
});
