import { describe, expect, it } from "vitest";
import {
  createCrackDetector,
  featuresFromSamples,
  FRAME_S,
  REARM_S,
  type DetectorEvent,
  type DetectorOptions,
  type Frame,
} from "./detector";

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scene {
  seconds: number;
  clicks?: number[];
  riseFrom?: number;
  riseGain?: number;
}

/** Synthetic frame stream: steady noise, optional click frames and a band rise. */
function scene(s: Scene, seed = 1): Frame[] {
  const rnd = prng(seed);
  const frames: Frame[] = [];
  const clickFrames = new Set((s.clicks ?? []).map((c) => Math.round(c / FRAME_S)));
  for (let i = 1; i <= Math.round(s.seconds / FRAME_S); i++) {
    const t = i * FRAME_S;
    const gain = s.riseFrom != null && t >= s.riseFrom ? (s.riseGain ?? 1.5) : 1;
    const rms = 0.01 * gain * (1 + 0.2 * (rnd() - 0.5));
    const peak = clickFrames.has(i) ? rms * 12 : rms * (2.5 + 0.3 * rnd());
    frames.push({ t, rms, peak, full: rms * 4 });
  }
  return frames;
}

function run(frames: Frame[], opts: DetectorOptions = {}, onFrame?: (f: Frame, ev: DetectorEvent[]) => void) {
  const det = createCrackDetector(opts);
  const events: DetectorEvent[] = [];
  for (const f of frames) {
    const ev = det.push(f);
    events.push(...ev);
    onFrame?.(f, ev);
  }
  return { det, events };
}

const alerts = (ev: DetectorEvent[]) => ev.filter((e) => e.type === "alert");

describe("crack detector", () => {
  it("stays quiet on steady noise", () => {
    const { events } = run(scene({ seconds: 120 }));
    expect(events).toEqual([]);
  });

  it("does not alert on sparse clicks before armAt", () => {
    const { events } = run(scene({ seconds: 90, clicks: [10, 25, 40] }), { armAt: 90 });
    expect(events.filter((e) => e.type === "pop")).toHaveLength(3);
    expect(alerts(events)).toHaveLength(0);
  });

  it("does not alert on a click cluster that happens before armAt", () => {
    const { events } = run(scene({ seconds: 90, clicks: [20, 20.5, 21, 21.5, 22, 22.5] }), { armAt: 60 });
    expect(alerts(events)).toHaveLength(0);
  });

  it("alerts exactly once near a cluster with a band rise after armAt", () => {
    const { events } = run(scene({ seconds: 80, riseFrom: 40, clicks: [45, 46, 47.5, 49, 50] }), { armAt: 30 });
    const a = alerts(events);
    expect(a).toHaveLength(1);
    expect(a[0].t).toBeGreaterThanOrEqual(47.4);
    expect(a[0].t).toBeLessThan(49);
    expect(a[0]).toMatchObject({ rise: true });
  });

  it("alerts on a dense cluster even without a band rise", () => {
    const { events } = run(scene({ seconds: 40, clicks: [30, 30.5, 31, 31.5, 32] }));
    expect(alerts(events)).toHaveLength(1);
    expect(alerts(events)[0]).toMatchObject({ rise: false, pops: 5 });
    const few = run(scene({ seconds: 40, clicks: [30, 30.5, 31] }));
    expect(alerts(few.events)).toHaveLength(0);
  });

  it("re-arms only after dismiss and REARM_S", () => {
    const frames = scene({
      seconds: 90,
      clicks: [30, 30.5, 31, 31.5, 32, 40, 40.5, 41, 41.5, 42, 70, 70.5, 71, 71.5, 72],
    });
    const det = createCrackDetector();
    const got: number[] = [];
    let dismissedAt = -1;
    for (const f of frames) {
      for (const e of det.push(f)) if (e.type === "alert") got.push(e.t);
      if (got.length === 1 && dismissedAt < 0 && f.t >= 33) {
        det.dismiss();
        dismissedAt = f.t;
      }
    }
    // Cluster at 40 falls inside REARM_S of the dismiss (33 + 20 = 53); the one at 70 does not.
    expect(got).toHaveLength(2);
    expect(got[0]).toBeLessThan(33);
    expect(got[1] - dismissedAt).toBeGreaterThanOrEqual(REARM_S);
    expect(got[1]).toBeGreaterThanOrEqual(71);
  });

  it("does not re-alert without dismiss", () => {
    const { events } = run(scene({ seconds: 90, clicks: [30, 30.5, 31, 31.5, 32, 70, 70.5, 71, 71.5, 72] }));
    expect(alerts(events)).toHaveLength(1);
  });

  it("honours setArmAt", () => {
    const det = createCrackDetector({ armAt: 1000 });
    let n = 0;
    for (const f of scene({ seconds: 40, clicks: [30, 30.5, 31, 31.5, 32] })) {
      if (f.t > 20) det.setArmAt(null);
      n += det.push(f).filter((e) => e.type === "alert").length;
    }
    expect(n).toBe(1);
  });
});

describe("featuresFromSamples", () => {
  it("shows a peak frame for a synthetic click and a quiet floor elsewhere", () => {
    const sr = 16000;
    const rnd = prng(7);
    const x = new Float32Array(sr * 4);
    for (let i = 0; i < x.length; i++) x[i] = 0.01 * (rnd() - 0.5) + 0.05 * Math.sin((2 * Math.PI * 120 * i) / sr);
    const at = Math.round(2.02 * sr);
    for (let k = 0; k < 24; k++) x[at + k] += (k % 2 ? -1 : 1) * 0.8 * Math.exp(-k / 6);
    const frames = featuresFromSamples(x, sr);
    expect(frames).toHaveLength(80);
    const hit = frames.reduce((a, b) => (b.peak > a.peak ? b : a));
    expect(hit.t).toBeGreaterThan(2.0);
    expect(hit.t).toBeLessThanOrEqual(2.1);
    const quiet = frames.filter((f) => Math.abs(f.t - hit.t) > 0.3 && f.t > 0.5).map((f) => f.peak);
    expect(hit.peak).toBeGreaterThan(8 * Math.max(...quiet));
    // The 120 Hz hum is mostly removed by the high-pass but still shows in the broadband RMS.
    expect(frames[10].full).toBeGreaterThan(frames[10].rms * 3);
  });
});

describe("stop", () => {
  it("never alerts after first crack is marked", () => {
    const control = createCrackDetector({ armAt: null });
    const d = createCrackDetector({ armAt: null });
    d.stop();
    for (let i = 0; i < 2000; i++) {
      const t = i * 0.05;
      const loud = i > 400 && i % 7 === 0;
      const f = { t, rms: 0.01, peak: loud ? 0.2 : 0.025, full: loud ? 0.3 : 0.02 };
      control.push(f);
      d.push(f);
    }
    expect(control.state().alerted).toBe(true);
    expect(d.state().stopped).toBe(true);
    expect(d.state().alerted).toBe(false);
  });
});
