import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseKlog } from "../klog";
import { parseKpro } from "../../../shared/lib/kpro";
import { planFromProfile, shortDevelopmentS, MIN_DEVELOPMENT_S } from "../crackListen/plan";
import { createLiveMonitor, trailingRor, MONITOR_ALERT_HOLD_S, type MonitorEvent } from "./monitor";
import { replayLog, runMonitorOnLog, samplesFromLog } from "./replay";
import { logMatchesRun, pickNewestLogAfter } from "./import";

const read = (f: string) => readFileSync(`public/examples/${f}`, "utf8");
const profile = parseKpro(read("example-profile-a.kpro"), "example-profile-a.kpro");
const log = parseKlog(read("example-align-a.klog"), "example-align-a.klog");

describe("trailingRor", () => {
  it("recovers a constant slope in degC/min", () => {
    const ts = Array.from({ length: 30 }, (_, i) => i);
    const vs = ts.map((t) => 20 + (t * 12) / 60); // 12 degC/min
    expect(trailingRor(ts, vs)).toBeCloseTo(12, 6);
  });
  it("is null with too few samples", () => {
    expect(trailingRor([0, 1, 2], [1, 2, 3])).toBeNull();
  });
});

describe("deviation alerts", () => {
  const feed = (m: ReturnType<typeof createLiveMonitor>, from: number, to: number, dev: number) => {
    const ev: MonitorEvent[] = [];
    for (let t = from; t <= to; t++) ev.push(...m.push({ t, meanTemp: 100 + dev, profileTemp: 100 }));
    return ev;
  };
  it("fires once after the hold time, not on a within-band wobble", () => {
    const m = createLiveMonitor(null);
    expect(feed(m, 31, 60, 2)).toHaveLength(0);
    const ev = feed(m, 61, 61 + MONITOR_ALERT_HOLD_S + 20, 3.5);
    expect(ev.filter((e) => e.type === "deviation")).toHaveLength(1);
    expect(ev[0]).toMatchObject({ type: "deviation", dir: "above" });
    expect(m.snapshot().state).toBe("above");
  });
  it("hysteresis: stays alerted at 2.5, clears at 1.9, re-fires only after clearing", () => {
    const m = createLiveMonitor(null);
    feed(m, 31, 60, -4);
    expect(m.snapshot().state).toBe("below");
    expect(feed(m, 61, 80, -2.5)).toHaveLength(0);
    expect(m.snapshot().state).toBe("below");
    expect(feed(m, 81, 82, -1.9).map((e) => e.type)).toEqual(["deviation-clear"]);
    const again = feed(m, 83, 120, -4);
    expect(again.filter((e) => e.type === "deviation")).toHaveLength(1);
  });
  it("ignores the charge transient", () => {
    const m = createLiveMonitor(null);
    expect(feed(m, 0, 29, 10)).toHaveLength(0);
  });
});

describe("first-crack prediction", () => {
  it("extrapolates to expect_fc from the current RoR", () => {
    const m = createLiveMonitor({ ...profile, raw: { ...profile.raw, expect_fc: "200" } });
    for (let t = 80; t <= 100; t++) m.push({ t, meanTemp: 90 + (t - 80) * 0.1, profileTemp: 90 });
    const p = m.snapshot().fcPrediction;
    expect(p).not.toBeNull();
    expect(p!.targetTemp).toBe(200);
    expect(p!.atS).toBeGreaterThan(100);
  });
  it("is null once the temperature is reached", () => {
    const m = createLiveMonitor({ ...profile, raw: { ...profile.raw, expect_fc: "100" } });
    for (let t = 60; t <= 120; t++) m.push({ t, meanTemp: 50 + t / 2 });
    expect(m.snapshot().fcPrediction).toBeNull();
  });
  it("is null once crack is marked", () => {
    const m = createLiveMonitor({ ...profile, raw: { ...profile.raw, expect_fc: "300" } });
    m.markFc(70);
    for (let t = 60; t <= 90; t++) m.push({ t, meanTemp: 50 + t / 2 });
    expect(m.snapshot().fcPrediction).toBeNull();
  });
});

describe("replay of the example log", () => {
  it("instant replay records a log with the same crack, end and length", () => {
    const { monitor } = runMonitorOnLog(log, profile);
    const rec = monitor.toLog();
    expect(rec.firstCrack).toBe(log.firstCrack);
    expect(rec.roastEnd).toBe(log.roastEnd);
    expect(rec.rows.length).toBe(Math.floor(log.roastEnd) + 1);
    expect(rec.header.expect_fc).toBe(profile.raw.expect_fc);
    expect(rec.developmentPercent).toBe(Math.round(((log.roastEnd - log.firstCrack!) / log.roastEnd) * 100));
  });
  it("predicts first crack near the logged mark about 60 s before it", () => {
    // The example profile has expect_fc 0 (unset); the log passes 204 degC at its marked crack.
    const m = createLiveMonitor({ ...profile, raw: { ...profile.raw, expect_fc: "204" } });
    let atMinus60: number | null = null;
    replayLog(
      log,
      (s) => {
        m.push(s);
        if (s.t === (log.firstCrack as number) - 60) atMinus60 = m.snapshot().fcPrediction?.atS ?? null;
      },
      () => {},
      { instant: true },
    );
    expect(atMinus60).not.toBeNull();
    expect(Math.abs((atMinus60 as unknown as number) - (log.firstCrack as number))).toBeLessThan(40);
  });
  it("timed replay delivers every sample and respects stop", async () => {
    let n = 0;
    const h = replayLog(log, () => void n++, () => {}, { speed: 100000 });
    await h.done;
    expect(n).toBe(samplesFromLog(log).length);
    let k = 0;
    const h2 = replayLog(log, () => void k++, () => {}, { speed: 1 });
    h2.stop();
    await h2.done;
    expect(k).toBe(1);
  });
  it("a drifting stream raises a deviation alert", () => {
    const m = createLiveMonitor(profile);
    const drift = samplesFromLog(log).map((s) => (s.t > 100 ? { ...s, meanTemp: (s.meanTemp as number) - 6 } : s));
    const events = drift.flatMap((s) => m.push(s));
    expect(events.some((e) => e.type === "deviation" && e.dir === "below")).toBe(true);
  });
});

describe("short development warning", () => {
  it("warns when the planned end leaves under 60 s", () => {
    const plan = { yellowS: 200, fcS: 259, fcTemp: 204.5, endS: 302, targetDtr: 0.14 };
    expect(shortDevelopmentS(plan, null)).toBe(43);
    expect(shortDevelopmentS(plan, 240)).toBeNull();
    expect(shortDevelopmentS({ ...plan, endS: 259 + MIN_DEVELOPMENT_S }, null)).toBeNull();
    expect(shortDevelopmentS({ ...plan, fcS: null }, null)).toBeNull();
  });
  it("runs on a real plan", () => {
    const v = shortDevelopmentS(planFromProfile(profile), null);
    expect(v === null || v < MIN_DEVELOPMENT_S).toBe(true);
  });
});

describe("log import", () => {
  it("picks the newest klog after the run start", () => {
    const files = [
      { name: "a.klog", lastModified: 1_000_000 },
      { name: "b.klog", lastModified: 5_000_000 },
      { name: "c.klog", lastModified: 6_000_000 },
      { name: "x.kpro", lastModified: 9_000_000 },
    ];
    expect(pickNewestLogAfter(files, 5_000_000)?.name).toBe("c.klog");
    expect(pickNewestLogAfter(files, 7_000_000)).toBeNull();
  });
  it("matches a log to a run by roast_date", () => {
    const { monitor } = runMonitorOnLog(log, profile);
    const rec = monitor.toLog("x.klog", new Date("2026-12-08T15:00:00Z"));
    const session = {
      id: "s",
      startedAt: "2026-12-08T14:58:00Z",
      chargeAt: "2026-12-08T15:00:30Z",
      alerts: [],
      marks: [],
      trace: [],
      detector: "1",
    };
    expect(logMatchesRun(session, rec)).toBe(true);
    expect(logMatchesRun({ ...session, startedAt: "2026-12-08T10:00:00Z", chargeAt: "2026-12-08T10:00:30Z" }, rec)).toBe(false);
  });
});
