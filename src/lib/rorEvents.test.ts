import { describe, expect, it } from "vitest";
import { parseKlog } from "./klog";
import { detectRorEvents } from "./rorEvents";

/** Synthetic 1 s klog: mean temp 20 + 0.75 t (150 °C at ~173 s, 200 °C at 240 s). */
function klog(opts: { ror: (t: number) => number; profile: (t: number) => number; fc?: number; expectFc?: number }) {
  const lines = [
    "profile_short_name:Synth",
    "roast_levels:205,208,210,212,214,216,218",
    "roasting_level:3.0",
    ...(opts.expectFc != null ? [`expect_fc:${opts.expectFc}`] : []),
    ...(opts.fc != null ? [`!first_crack:${opts.fc}`] : []),
    "!roast_end:300",
    "!roast_end_reason:0",
    "offsets",
    "time\t#spot_temp\t#=temp\t=mean_temp\t=profile\tprofile_ROR\t=actual_ROR\t#=desired_ROR\tpower_kW\t#volts-9\t#Kp\t#Ki\t#Kd\t#^actual_fan_RPM",
  ];
  for (let t = 0; t <= 320; t++) {
    const m = 20 + 0.75 * t;
    lines.push([t, m, m, m, m, opts.profile(t), opts.ror(t), 0, 1, 0, 0, 0, 0, 14000].join("\t"));
  }
  return parseKlog(lines.join("\n") + "\n", "synth.klog");
}

const ramp = (t: number, a: number, ta: number, b: number, tb: number) => a + ((b - a) * (t - ta)) / (tb - ta);
const crashy = (t: number) =>
  t < 170 ? 12 : t < 225 ? 25 : t < 245 ? ramp(t, 25, 225, 1, 245) : t < 260 ? 1 : t < 275 ? ramp(t, 1, 260, 10, 275) : 10;

describe("detectRorEvents", () => {
  it("finds nothing on a smooth declining RoR", () => {
    const log = klog({ ror: (t) => 22 - t * 0.05, profile: (t) => 22 - t * 0.05, fc: 240 });
    expect(detectRorEvents(log)).toEqual([]);
  });

  it("finds surge, crash and flick", () => {
    const log = klog({ ror: crashy, profile: () => 10, fc: 240 });
    const ev = detectRorEvents(log);
    expect(ev.map((e) => e.kind)).toEqual(["surge", "crash", "flick"]);
    const crash = ev.find((e) => e.kind === "crash")!;
    expect(crash.magnitude).toBeGreaterThan(8);
    expect(crash.fcSource).toBe("marked");
    const flick = ev.find((e) => e.kind === "flick")!;
    expect(flick.tStart).toBeGreaterThanOrEqual(crash.tEnd);
    expect(flick.magnitude).toBeGreaterThanOrEqual(4);
  });

  it("does not flag a crash that follows a designed sharp drop at crack", () => {
    const designed = (t: number) => (t < 235 ? 19 : t < 250 ? ramp(t, 19, 235, 3.6, 250) : 3.6);
    const log = klog({ ror: designed, profile: designed, fc: 240 });
    expect(detectRorEvents(log).map((e) => e.kind)).toEqual([]);
  });

  it("uses the expect_fc crossing when crack is not marked", () => {
    const ev = detectRorEvents(klog({ ror: crashy, profile: () => 10, expectFc: 200 }));
    expect(ev.some((e) => e.kind === "crash")).toBe(true);
    expect(ev.every((e) => e.fcSource === "expected")).toBe(true);
  });

  it("skips crash and flick without any crack reference", () => {
    const ev = detectRorEvents(klog({ ror: crashy, profile: () => 10 }));
    expect(ev.some((e) => e.kind === "crash" || e.kind === "flick")).toBe(false);
  });
});
