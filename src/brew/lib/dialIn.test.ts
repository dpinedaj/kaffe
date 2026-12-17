import { describe, expect, it } from "vitest";
import { closestOffset, nextDial, nextMove } from "./dialIn";
import type { JournalEntry } from "./journal";
import type { TasteBalance, TasteStrength } from "../../shared/lib/tasteLog";

const GRINDER = "comandante-c40";

function row(
  day: number,
  setting: number | undefined,
  balance?: TasteBalance,
  strength: TasteStrength = "right",
  grinderId: string | undefined = GRINDER,
): JournalEntry {
  return {
    at: `2026-03-${String(day).padStart(2, "0")}T08:00:00Z`,
    lot: "coffee:a",
    method: "v60",
    recipe: "V60",
    doseG: 15,
    waterG: 250,
    ratio: 16.7,
    grind: "medium",
    setting,
    grinderId: setting != null ? grinderId : undefined,
    taste: balance ? { balance, strength } : undefined,
  };
}

describe("nextDial", () => {
  it("is empty when nothing is tasted", () => {
    expect(nextDial([row(3, 20), row(2, 21)])).toBeUndefined();
  });

  it("keeps grind and ratio for a balanced, right cup", () => {
    const d = nextDial([row(2, 20, "balanced")]);
    expect(d?.basis).toBe("keep");
    expect(d?.grind.toLabel).toBe(d?.grind.fromLabel);
    expect(d?.ratio.to).toBe(d?.ratio.from);
  });

  it("steps finer for sour and coarser for bitter on a grinder", () => {
    const sour = nextDial([row(2, 20, "sour")]);
    expect(sour?.basis).toBe("step");
    expect(sour?.grind.direction).toBe("finer");
    expect(sour!.grind.toValue!).toBeLessThan(20);
    const bitter = nextDial([row(2, 20, "bitter")]);
    expect(bitter?.grind.direction).toBe("coarser");
    expect(bitter!.grind.toValue!).toBeGreaterThan(20);
  });

  it("brackets between an earlier sour and the latest bitter cup", () => {
    const d = nextDial([row(3, 16, "bitter"), row(2, 24, "sour")]);
    expect(d?.basis).toBe("bracket");
    expect(d?.grind.toValue).toBe(20);
    expect(d?.grind.direction).toBe("coarser");
  });

  it("does not bracket across different grinders", () => {
    const d = nextDial([row(3, 16, "bitter"), row(2, 24, "sour", "weak", "timemore-c2")]);
    expect(d?.basis).toBe("step");
  });

  it("moves the ratio for weak and strong cups", () => {
    expect(nextDial([row(2, 20, "balanced", "weak")])?.ratio.to).toBeCloseTo(15.5, 1);
    expect(nextDial([row(2, 20, "balanced", "strong")])?.ratio.to).toBeCloseTo(17.9, 1);
  });

  it("falls back to a grind word without a grinder setting", () => {
    const d = nextDial([row(2, undefined, "sour")]);
    expect(d?.grind.kind).toBe("word");
    expect(d?.grind.toLabel).toBe("medium-fine");
  });

  it("uses the latest tasted brew, skipping untasted ones", () => {
    const d = nextDial([row(4, 20), row(3, 20, "bitter")]);
    expect(d?.grind.direction).toBe("coarser");
  });
});

describe("closestOffset", () => {
  it("picks the offset landing nearest the target", () => {
    expect(closestOffset(22, (o) => 20 + o)).toBe(2);
    expect(closestOffset(100, (o) => 20 + o)).toBe(3);
    expect(closestOffset(20, (o) => 20 + o)).toBe(0);
  });
});

import { niceDomain } from "./dialIn";

describe("niceDomain", () => {
  it("pads flat data and returns round ticks", () => {
    const d = niceDomain([15, 15], { flatPad: 2, minStep: 1 });
    expect(d.domain).toEqual([13, 17]);
    expect(d.ticks.every((n) => Number.isInteger(n))).toBe(true);
  });
  it("never produces float noise", () => {
    const d = niceDomain([15.06, 17.3], { flatPad: 1, minStep: 0.5 });
    expect(d.ticks.every((n) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-9)).toBe(true);
  });
});

import { sweetSpot } from "./dialIn";

describe("sweetSpot", () => {
  it("spans the latest bitter to the latest sour setting", () => {
    expect(sweetSpot([row(3, 16, "bitter"), row(2, 24, "sour")])).toEqual({ lo: 16, hi: 24 });
  });
  it("needs both verdicts, in the right order", () => {
    expect(sweetSpot([row(2, 24, "sour")])).toBeUndefined();
    expect(sweetSpot([row(3, 24, "bitter"), row(2, 16, "sour")])).toBeUndefined();
  });
});

import { resolveGrindSetting, snapSetting, withSettingAt } from "./grinders";

describe("setting snapping", () => {
  it("snaps float noise to the grinder notch", () => {
    expect(snapSetting(15.059999999999999, "clicks")).toBe(15);
    expect(snapSetting(15.26, "dial")).toBe(15.5);
  });
  it("moves a resolved setting to an exact value and relabels it", () => {
    const base = resolveGrindSetting(GRINDER, "v60", "medium")!;
    const moved = withSettingAt(base, 14.04);
    expect(moved.at).toBe(14);
    expect(moved.label.startsWith("14 clicks")).toBe(true);
  });
});

import { biasedSetting, coffeeCalibration, sameBand } from "./dialIn";

describe("coffeeCalibration", () => {
  const model = resolveGrindSetting(GRINDER, "v60", "medium")!;
  const withModel = (r: JournalEntry, modelAt?: number): JournalEntry => ({ ...r, modelAt });

  it("is the suggested setting minus what the model proposed", () => {
    const cal = coffeeCalibration([withModel(row(2, 20, "balanced"), 18)], GRINDER);
    expect(cal?.grindBias).toBe(2);
  });
  it("falls back to the plain band position without modelAt", () => {
    const cal = coffeeCalibration([row(2, 20, "balanced")], GRINDER);
    expect(cal?.grindBias).toBe(Math.round(20 - model.at));
  });
  it("carries over to a different technique, dose or goals on the same grinder", () => {
    const cal = coffeeCalibration([withModel(row(2, 20, "balanced"), 18)], GRINDER)!;
    const other = resolveGrindSetting(GRINDER, "v60", "medium-fine")!; // a different recipe's proposal
    const v = biasedSetting(other, cal.grindBias!);
    expect(v).toBe(Math.round(other.at + 2));
  });
  it("does not carry across grind bands or grinders", () => {
    const cal = coffeeCalibration([withModel(row(2, 20, "balanced"), 18)], GRINDER)!;
    expect(sameBand(cal, "espresso")).toBe(false);
    expect(sameBand(cal, "v60")).toBe(true);
    expect(coffeeCalibration([row(2, 20, "balanced")], "timemore-c2")?.grindBias).toBeUndefined();
  });
  it("clamps to the band", () => {
    expect(biasedSetting(model, 100)).toBe(model.hi);
    expect(biasedSetting(model, -100)).toBe(Math.max(model.lo, model.grinder.minSafe ?? model.lo));
  });
  it("keeps only the strength factor when no grinder matches", () => {
    const cal = coffeeCalibration([row(2, undefined, "balanced", "weak")], undefined);
    expect(cal?.strength).toBe("weak");
    expect(cal?.grindBias).toBeUndefined();
  });
});

describe("nextMove", () => {
  it("keeps the grind and leaves the ratio out for a balanced, right cup", () => {
    expect(nextMove(nextDial([row(2, 20, "balanced")])!)).toEqual({ grind: "keep" });
  });

  it("counts whole clicks on a click grinder", () => {
    const sour = nextMove(nextDial([row(2, 20, "sour")])!);
    expect(sour.grind).toBe("finer");
    expect(sour.clicks).toBeGreaterThanOrEqual(1);
    expect(nextMove(nextDial([row(2, 20, "bitter")])!).grind).toBe("coarser");
  });

  it("has no clicks without a grinder, and carries a ratio that moves", () => {
    const m = nextMove(nextDial([row(2, undefined, "sour", "weak")])!);
    expect(m.grind).toBe("finer");
    expect(m.clicks).toBeUndefined();
    expect(m.ratio).toBeLessThan(16.7);
  });
});
