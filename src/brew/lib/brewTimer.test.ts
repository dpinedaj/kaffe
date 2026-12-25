import { describe, expect, it } from "vitest";
import { BREW_METHODS } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import { buildTimeline, formatTimer, rewind, stepIndexAt, stepPhase, stepSeconds, tapSeconds } from "./brewTimer";
import { tasteTips } from "./taste";

describe("brew timer", () => {
  it("reads step clocks the cards print", () => {
    expect(stepSeconds("0:45")).toBe(45);
    expect(stepSeconds("~1:00")).toBe(60);
    expect(stepSeconds("8:00–10:00")).toBe(480);
    expect(stepSeconds("45 s")).toBe(45);
    expect(stepSeconds("Prep")).toBeNull();
  });

  it("splits prep, timed and after steps and walks them in order", () => {
    const card = recommendBrew({ method: "v60", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 4 });
    const tl = buildTimeline(card.steps, card.timeS);
    expect(tl.prep.length).toBe(1);
    expect(tl.timed[0].s).toBe(0);
    expect(stepIndexAt(tl, 0)).toBe(0);
    expect(stepIndexAt(tl, 50)).toBe(1);
    expect(tl.totalS).toBeGreaterThanOrEqual(card.timeS);
  });

  it("gives every method a timeline that starts at 0:00", () => {
    for (const m of BREW_METHODS) {
      const card = recommendBrew({ method: m.id, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 16 });
      const tl = buildTimeline(card.steps, card.timeS);
      expect(tl.timed.length, m.id).toBeGreaterThan(0);
      expect(tl.timed[0].s, m.id).toBe(0);
    }
  });

  it("formats minutes and hours", () => {
    expect(formatTimer(75)).toBe("1:15");
    expect(formatTimer(16 * 3600)).toBe("16:00:00");
  });
});

describe("taste compass", () => {
  it("maps sour to finer, bitter to coarser, weak and strong to ratio", () => {
    const r = { grind: "medium" as const, ratioN: 16, method: "v60" as const };
    expect(tasteTips("sour", "right", r)[0]).toEqual({ key: "taste.tip.finer", vars: { grind: "medium-fine" } });
    expect(tasteTips("bitter", "right", r)[0].key).toBe("taste.tip.coarser");
    expect(tasteTips("balanced", "weak", r)[0].key).toBe("taste.tip.stronger");
    expect(tasteTips("balanced", "strong", r)[0].vars?.ratio).toBe("1:17.1");
    expect(tasteTips("balanced", "right", r)[0].key).toBe("taste.tip.keep");
  });
  it("splits a pour step into a pour window and a wait", () => {
    const step = { at: "0:45", title: "Main pour", detail: "", kind: "pour" as const, fromG: 50, toG: 150, pourEndS: 75 };
    const early = stepPhase(step, 105, 60);
    expect(early.phase).toBe("pour");
    expect(early.remainingS).toBe(15);
    expect(early.expectedG).toBe(100);
    expect(stepPhase(step, 105, 45).expectedG).toBe(50);
    const wait = stepPhase(step, 105, 80);
    expect(wait).toMatchObject({ phase: "wait", remainingS: 25, expectedG: 150 });
  });

  it("treats a flip, open or lift as an instant action and plain cards as other", () => {
    expect(stepPhase({ at: "3:30", title: "Lift", detail: "", kind: "remove" }, 240, 215).phase).toBe("instant");
    expect(stepPhase({ at: "1:00", title: "Mine", detail: "" }, 120, 70)).toMatchObject({ phase: "other", remainingS: 50 });
    // A pour without a window (an old saved recipe) stays a plain card.
    expect(stepPhase({ at: "0:00", title: "Pour", detail: "", kind: "pour", toG: 100 }, 60, 10).phase).toBe("other");
  });
});

describe("drawdown time", () => {
  it("is the time since 0:00 while the clock runs or has ended, and the clock's own time while paused", () => {
    expect(tapSeconds(223_040, 100_000, null)).toBe(123);
    expect(tapSeconds(500_000, 100_000, 90)).toBe(90);
  });

  it("drops the readings and the tap later than the time jumped back to", () => {
    const trace = [{ tS: 10, g: 40 }, { tS: 45, g: 50 }, { tS: 80, g: 150 }];
    expect(rewind(trace, 70, 45)).toEqual({ trace: trace.slice(0, 2), tapS: null });
    expect(rewind(trace, 30, 45).tapS).toBe(30);
    expect(rewind([], null, 45)).toEqual({ trace: [], tapS: null });
  });
});
