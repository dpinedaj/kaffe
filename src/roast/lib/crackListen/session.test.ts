import { describe, expect, it } from "vitest";
import { parseKpro } from "../../../shared/lib/kpro";
import { BASELINE_KPRO } from "../template";
import { armAtFor, developmentNow, planFromProfile } from "./plan";
import {
  createTraceRecorder,
  exportSessionJson,
  klogRoastDateCandidates,
  matchSessionToLog,
  MAX_SESSIONS,
  sessionRoastTimes,
  upsertSession,
  type ListenSession,
} from "./session";

const mk = (id: string, startedAt: string, extra: Partial<ListenSession> = {}): ListenSession => ({
  id,
  startedAt,
  alerts: [],
  marks: [],
  trace: [],
  detector: "1",
  ...extra,
});

describe("sessions", () => {
  it("keeps the newest 30", () => {
    let list: ListenSession[] = [];
    for (let i = 0; i < 35; i++) list = upsertSession(list, mk(`s${i}`, new Date(2026, 0, 1, 0, i).toISOString()));
    expect(list).toHaveLength(MAX_SESSIONS);
    expect(list[0].id).toBe("s34");
    expect(upsertSession(list, { ...list[0], profileName: "x" })).toHaveLength(MAX_SESSIONS);
  });

  it("exports JSON that round-trips", () => {
    const s = mk("a", "2026-01-01T10:00:00Z", { profileName: "Test" });
    expect(JSON.parse(exportSessionJson(s))).toEqual(s);
  });

  it("matches a session by charge within 10 minutes", () => {
    const a = mk("a", "2026-03-05T09:50:00Z", { chargeAt: "2026-03-05T10:00:30Z" });
    const b = mk("b", "2026-03-05T14:00:00Z");
    expect(matchSessionToLog([a, b], "2026-03-05T10:03:00Z")?.id).toBe("a");
    expect(matchSessionToLog([a, b], "2026-03-05T10:30:00Z")).toBeNull();
    expect(matchSessionToLog([b], "2026-03-05T14:08:00Z")?.id).toBe("b");
    // roast_date as the roast end
    expect(matchSessionToLog([a], "2026-03-05T10:09:00Z", 540)?.id).toBe("a");
  });

  it("handles ambiguous klog dates with candidates", () => {
    const c = klogRoastDateCandidates("11/09/2026 03:01:35 UTC");
    expect(c).toEqual(["2026-09-11T03:01:35.000Z", "2026-11-09T03:01:35.000Z"]);
    expect(klogRoastDateCandidates("25/12/2026 03:00:00 UTC")).toEqual(["2026-12-25T03:00:00.000Z"]);
    const s = mk("n", "2026-11-09T02:55:00Z", { chargeAt: "2026-11-09T03:00:00Z" });
    expect(matchSessionToLog([s], c)?.id).toBe("n");
  });

  it("converts alert and mark times to roast time", () => {
    const s = mk("a", "2026-01-01T10:00:00Z", {
      chargeAt: "2026-01-01T10:01:00Z",
      alerts: [{ t: 600, at: "x", outcome: "marked" }],
      marks: [{ t: 615, at: "x", source: "alert" }],
    });
    expect(sessionRoastTimes(s)).toEqual({ alertS: 540, markS: 555 });
    expect(sessionRoastTimes(mk("b", "2026-01-01T10:00:00Z"))).toEqual({ alertS: null, markS: null });
  });

  it("downsamples the trace to one point per second", () => {
    const r = createTraceRecorder();
    for (let i = 1; i <= 60; i++) r.add({ t: i * 0.05, rms: 1, peak: 1, full: 2 });
    const t = r.snapshot();
    expect(t.length).toBeLessThanOrEqual(4);
    expect(t[0]).toEqual({ t: 0, rms: 1, full: 2 });
  });
});

describe("plan", () => {
  it("derives the timeline from a profile", () => {
    const profile = parseKpro(BASELINE_KPRO.replace("expect_fc:0.0", "expect_fc:200.0"), "t.kpro");
    const p = planFromProfile(profile);
    expect(p.fcTemp).toBe(200);
    expect(p.yellowS).toBeGreaterThan(0);
    expect(p.fcS).toBeGreaterThan(p.yellowS!);
    if (p.endS != null) expect(p.endS).toBeGreaterThan(p.fcS!);
  });

  it("has no fc when expect_fc is unset", () => {
    expect(planFromProfile(parseKpro(BASELINE_KPRO, "t.kpro")).fcS).toBeNull();
  });

  it("arms 90 s before expected crack, and not without a charge", () => {
    expect(armAtFor(30, 500)).toBe(440);
    expect(armAtFor(null, 500)).toBe(240);
    expect(armAtFor(30, null)).toBe(210);
    expect(armAtFor(30, 60)).toBe(30);
  });

  it("computes live development", () => {
    const d = developmentNow(600, 500, 0.2);
    expect(d.devS).toBe(100);
    expect(d.dtr).toBeCloseTo(1 / 6);
    expect(d.endS).toBeCloseTo(625);
  });
});
