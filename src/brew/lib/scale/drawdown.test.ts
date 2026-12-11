import { describe, expect, it } from "vitest";
import { actualFromTrace, detectDrawdown, type TraceSample } from "./drawdown";

/**
 * Dripper alone on the scale: it gains the poured water until `pourEnd`, then loses it as the bed drains
 * (fast at first, easing) until `stop`, leaving `left` g of wet grounds.
 */
function dripper(o: { pourEnd: number; stop: number; poured?: number; left?: number; hz?: number; noise?: boolean; seed?: number }): TraceSample[] {
  const hz = o.hz ?? 10;
  let seed = o.seed ?? 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const poured = o.poured ?? 250;
  const left = o.left ?? 35;
  const out: TraceSample[] = [];
  for (let t = 0; t <= o.stop + 25; t += 1 / hz) {
    let g: number;
    if (t <= o.pourEnd) g = (poured * t) / o.pourEnd;
    else if (t <= o.stop) {
      const f = (t - o.pourEnd) / (o.stop - o.pourEnd);
      g = left + (poured - left) * (1 - f) ** 2;
    } else g = left;
    const ts = o.noise ? t + (rnd() - 0.5) * 0.04 : t;
    const noisy = o.noise ? g + (rnd() - 0.5) * 0.12 : g;
    out.push({ tS: ts, g: Math.round(noisy * 10) / 10 });
  }
  return out;
}

/** Brewer and server both on the scale: the total only ever rises, then sits flat. */
function flat(o: { pourEnd: number; total: number }): TraceSample[] {
  return Array.from({ length: 2500 }, (_, i) => {
    const t = i / 10;
    return { tS: t, g: Math.round(Math.min(o.total, (o.total * t) / o.pourEnd) * 10) / 10 };
  });
}

describe("detectDrawdown", () => {
  it("dripper alone: the end is where the weight stops falling", () => {
    const trace = dripper({ pourEnd: 100, stop: 150 });
    const end = detectDrawdown(trace, 100)!;
    expect(end).toBeGreaterThan(130);
    expect(end).toBeLessThan(152);
  });
  it("copes with a noisy BOOKOO-like trace: 0.1 g steps, ~10 Hz, timing jitter", () => {
    const trace = dripper({ pourEnd: 100, stop: 150, noise: true });
    const end = detectDrawdown(trace, 100)!;
    expect(end).toBeGreaterThan(125);
    expect(end).toBeLessThan(156);
    expect(trace.every((s) => Math.abs(s.g * 10 - Math.round(s.g * 10)) < 1e-6)).toBe(true);
  });
  it("brewer + server on the scale: the weight stays flat, so nothing is detected", () => {
    expect(detectDrawdown(flat({ pourEnd: 100, total: 250 }), 100)).toBeNull();
  });
  it("a small dip under 2 g is not a drawdown", () => {
    const t = flat({ pourEnd: 100, total: 250 }).map((s) => (s.tS > 110 ? { ...s, g: 249 } : s));
    expect(detectDrawdown(t, 100)).toBeNull();
  });
  it("needs 3 s under 0.3 g/s: a short stall in the drain does not count", () => {
    const t: TraceSample[] = [];
    for (let s = 0; s <= 90; s += 0.1) {
      const g = s < 10 ? 200 : s < 40 ? 200 - (s - 10) * 3 : s < 42 ? 110 : Math.max(20, 110 - (s - 42) * 3);
      t.push({ tS: s, g: Math.round(g * 10) / 10 });
    }
    expect(detectDrawdown(t, 5)!).toBeGreaterThan(70);
  });
  it("is null with no water or when it never settles", () => {
    expect(detectDrawdown([], 0)).toBeNull();
    expect(detectDrawdown([{ tS: 0, g: 0 }, { tS: 5, g: 2 }, { tS: 10, g: 2 }], 0)).toBeNull();
    const falling = Array.from({ length: 200 }, (_, i) => ({ tS: i / 10, g: 200 - i }));
    expect(detectDrawdown(falling, 5)).toBeNull();
  });
  it("a gap in the readings restarts the quiet stretch", () => {
    const t: TraceSample[] = [];
    for (let s = 0; s <= 30; s += 0.1) t.push({ tS: s, g: s < 10 ? 100 - s * 2 : 80 });
    // settled from 10 s, but readings vanish 12-16 s
    const kept = t.filter((x) => x.tS < 12 || x.tS > 16);
    const end = detectDrawdown(kept, 0)!;
    expect(end).toBeGreaterThanOrEqual(16);
  });
});

describe("actualFromTrace", () => {
  const trace = dripper({ pourEnd: 100, stop: 150 });
  it("pour-over, dripper alone: dose, water, ratio, time at the end of the drawdown", () => {
    const a = actualFromTrace(trace, { doseG: 15, family: "pour", lastPourEndS: 100, elapsedS: 165 })!;
    expect(a.waterG).toBe(250);
    expect(a.ratio).toBe(16.7);
    expect(a.doseG).toBe(15);
    expect(a.drawdownS).toBeGreaterThan(30);
    expect(a.timeS).toBe(Math.round(100 + a.drawdownS!));
  });
  it("brewer + server: no auto drawdown, time is when the brew was closed", () => {
    const a = actualFromTrace(flat({ pourEnd: 100, total: 250 }), { doseG: 15, family: "pour", lastPourEndS: 100, elapsedS: 170 })!;
    expect(a.drawdownS).toBeUndefined();
    expect(a.timeS).toBe(170);
  });
  it("a tap on 'Drawdown done' records it, also without a trace of the fall; hybrids too", () => {
    const f = flat({ pourEnd: 100, total: 250 });
    const a = actualFromTrace(f, { doseG: 15, family: "pour", lastPourEndS: 100, elapsedS: 190, tappedS: 158.4 })!;
    expect(a).toMatchObject({ drawdownS: 58, timeS: 158 });
    expect(actualFromTrace(f, { doseG: 15, family: "hybrid", lastPourEndS: 100, elapsedS: 190, tappedS: 150 })!.drawdownS).toBe(50);
    expect(actualFromTrace(f, { doseG: 15, family: "immersion", lastPourEndS: 100, elapsedS: 190, tappedS: 150 })!.drawdownS).toBeUndefined();
  });
  it("immersion: time is when the brew was closed, no drawdown", () => {
    const a = actualFromTrace(trace, { doseG: 30, family: "immersion", lastPourEndS: 100, elapsedS: 240 })!;
    expect(a.timeS).toBe(240);
    expect(a.drawdownS).toBeUndefined();
  });
  it("espresso: yield and shot time, no drawdown", () => {
    const shot: TraceSample[] = Array.from({ length: 300 }, (_, i) => ({ tS: i / 10, g: Math.min(36, Math.round(i * 1.3) / 10) }));
    const a = actualFromTrace(shot, { doseG: 18, family: "pressure", lastPourEndS: 0, elapsedS: 28 })!;
    expect(a).toMatchObject({ doseG: 18, waterG: 36, ratio: 2, timeS: 28 });
  });
  it("nothing on the scale: no actual", () => {
    expect(actualFromTrace([], { doseG: 15, family: "pour", lastPourEndS: 90, elapsedS: 120 })).toBeUndefined();
  });
});
