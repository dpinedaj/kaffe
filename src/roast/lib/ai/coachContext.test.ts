import { describe, expect, it } from "vitest";
import { defaultIntent, generateProfile } from "../generate";
import { buildLiveContext, buildStudioContext, capContext, COACH_CONTEXT_MAX_CHARS } from "./coachContext";

describe("coach context builders", () => {
  it("studio context has the intent and headline numbers, under the cap", () => {
    const intent = { ...defaultIntent(), manualAnchors: [{ t: 1, v: 2 }] } as never;
    const ctx = buildStudioContext(intent, generateProfile(intent));
    expect(ctx.page).toBe("studio");
    expect(JSON.stringify(ctx).length).toBeLessThanOrEqual(COACH_CONTEXT_MAX_CHARS);
    expect("manualAnchors" in (ctx.intent as object)).toBe(false);
    expect((ctx.result as { totalTimeS: number }).totalTimeS).toBeGreaterThan(0);
  });

  it("live context reports state, planned BT and events, and caps size", () => {
    const curve = Array.from({ length: 60 }, (_, i) => ({ t: i * 10, v: 100 + i * 2 }));
    const plan = { yellowS: 300, fcS: 480, fcTemp: 196, endS: 580, targetDtr: 0.17 };
    const ctx = buildLiveContext({
      profileName: "x".repeat(500),
      plan,
      curve,
      stage: "charged",
      elapsedS: 200,
      events: [
        { kind: "charge", tS: 0 },
        { kind: "firstCrack", tS: 150 },
      ],
    });
    expect(ctx.page).toBe("live");
    expect(ctx.elapsedS).toBe(200);
    expect(ctx.plannedBtC).toBe(140);
    expect(ctx.plannedRorCPerMin).toBe(12);
    expect(ctx.developmentS).toBe(50);
    expect((ctx.profileName as string).length).toBe(80);
    expect(JSON.stringify(ctx).length).toBeLessThanOrEqual(COACH_CONTEXT_MAX_CHARS);
  });

  it("live context before charge has no planned readings", () => {
    const ctx = buildLiveContext({ plan: null, curve: [], stage: "started", elapsedS: null, events: [] });
    expect(ctx.plannedBtC).toBeNull();
    expect(ctx.plan).toBeNull();
  });

  it("capContext drops keys in order, then truncates", () => {
    const big = { page: "x", allowed: "a".repeat(100), rules: "b".repeat(100), keep: "k" };
    expect(Object.keys(capContext(big, 150))).toEqual(["page", "rules", "keep"]);
    expect(capContext(big, 10)).toEqual({ page: "x", truncated: true });
  });
});
