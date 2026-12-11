import { describe, expect, it } from "vitest";
import { detectFirstPour, pourCoach, smoothFlow, toleranceG } from "./pourCoach";
import { autoStartStep } from "./pourCoach";
import { SimulatedScale } from "./simulated";

const base = { fromG: 0, toG: 100, startS: 0, pourEndS: 40 };

describe("pourCoach", () => {
  it("tolerance is max(8 g, 6% of the pour)", () => {
    expect(toleranceG(0, 100)).toBe(8);
    expect(toleranceG(50, 350)).toBe(18);
  });
  it("on-track within tolerance", () => {
    const r = pourCoach({ ...base, elapsedS: 20, grams: 55 });
    expect(r.expectedG).toBe(50);
    expect(r.status).toBe("on-track");
    expect(r.hint).toBe("onTrack");
  });
  it("behind / ahead", () => {
    expect(pourCoach({ ...base, elapsedS: 20, grams: 30 })).toMatchObject({ status: "behind", hint: "faster", deltaG: -20 });
    expect(pourCoach({ ...base, elapsedS: 20, grams: 75 })).toMatchObject({ status: "ahead", hint: "slower" });
  });
  it("done at target, over past tolerance", () => {
    expect(pourCoach({ ...base, elapsedS: 38, grams: 100 }).status).toBe("done");
    expect(pourCoach({ ...base, elapsedS: 38, grams: 100 }).hint).toBe("stop");
    expect(pourCoach({ ...base, elapsedS: 40, grams: 112 }).status).toBe("over");
  });
  it("expected is clamped before the start and after the end", () => {
    expect(pourCoach({ ...base, elapsedS: -5, grams: 0 }).expectedG).toBe(0);
    expect(pourCoach({ ...base, elapsedS: 90, grams: 60 }).expectedG).toBe(100);
  });
  it("uses fromG for later pours", () => {
    const r = pourCoach({ fromG: 50, toG: 150, startS: 45, pourEndS: 65, elapsedS: 55, grams: 100 });
    expect(r.expectedG).toBe(100);
    expect(r.status).toBe("on-track");
  });
});

describe("detectFirstPour", () => {
  it("fires above 2 g only when enabled and stopped", () => {
    expect(detectFirstPour(2.5, true, true)).toBe(true);
    expect(detectFirstPour(2, true, true)).toBe(false);
    expect(detectFirstPour(5, true, false)).toBe(false);
    expect(detectFirstPour(5, false, true)).toBe(false);
  });
});

describe("smoothFlow", () => {
  it("averages the last second only", () => {
    const s = [{ at: 0, gps: 10 }, { at: 1500, gps: 4 }, { at: 2000, gps: 6 }];
    expect(smoothFlow(s, 2200)).toBe(5);
    expect(smoothFlow([], 100)).toBe(0);
  });
});

describe("SimulatedScale", () => {
  it("integrates the programmed flow and tares", async () => {
    let t = 0;
    const sim = new SimulatedScale([{ fromS: 0, toS: 10, gps: 5 }], () => t, 0);
    await sim.connect();
    let last = 0;
    sim.onReading((r) => (last = r.grams));
    for (t = 100; t <= 4000; t += 100) sim.step(t);
    expect(last).toBeGreaterThan(19);
    expect(last).toBeLessThan(21);
    await sim.tare();
    sim.step(4100);
    expect(Math.abs(last)).toBeLessThan(1);
  });
});

describe("autoStartStep (start timer on first pour)", () => {
  it("does not start when the brewer is set down on an empty scale", () => {
    expect(autoStartStep(null, 0, false)).toBe(null);
    expect(autoStartStep(0, 0, false)).toBe(null);
    expect(autoStartStep(0, 380, false)).toBe(null);
  });
  it("arms on a tare and starts on gradual water", () => {
    expect(autoStartStep(380, 0.2, false)).toBe("arm");
    expect(autoStartStep(0.2, 1.5, true)).toBe(null);
    expect(autoStartStep(1.5, 4.8, true)).toBe("start");
  });
  it("a sudden jump after a tare disarms instead of starting", () => {
    expect(autoStartStep(0, 300, true)).toBe("disarm");
  });
  it("small negative drift after tare still arms", () => {
    expect(autoStartStep(15, -0.6, false)).toBe("arm");
  });
});
