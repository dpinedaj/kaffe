import { describe, expect, it } from "vitest";
import { parseAlog, parsePythonLiteral } from "./alog";
import { computePhases } from "./overlay";
import { detectRorEvents } from "./rorEvents";

/** Synthetic Artisan-style file (written for these tests): 1 s samples, charge at sample 10. */
function synthAlog(): string {
  const timex: number[] = [];
  const bt: number[] = [];
  const et: number[] = [];
  for (let i = 0; i <= 700; i++) {
    const t = i - 10; // seconds from charge
    timex.push(i);
    // BT ramps 30 C/min to ~310 C at 440 s, then nearly flat.
    bt.push(t < 0 ? 180 : t <= 440 ? 90 + 0.5 * t : 310 + (t - 440) * 0.05);
    et.push(bt[i] + 40);
  }
  return `{'version': '3.0.0', 'title': 'Synth ethiopia', 'roastisodate': '2026-03-05', 'mode': 'C',
'weight': [100.0, 85.0, 'g'], 'beans': 'x\\'y', 'flag': True, 'nothing': None,
'timex': [${timex.join(", ")}], 'temp1': [${et.join(", ")}], 'temp2': [${bt.join(", ")}],
'timeindex': [10, 160, 330, 0, 0, 0, 610, 0],
'computed': {'DEV_ratio': 18.5, 'DROP_time': 600.0}, 'trailing': (1, 2,),}`;
}

describe("parsePythonLiteral", () => {
  it("parses dict, list, tuple, strings, numbers, bool, None", () => {
    expect(
      parsePythonLiteral("{'a': [1, -2.5, 3e2], 'b': (1,), 'c': 'it\\'s', \"d\": True, 'e': None, 'f': False}"),
    ).toEqual({ a: [1, -2.5, 300], b: [1], c: "it's", d: true, e: null, f: false });
  });
  it("never evaluates code", () => {
    expect(() => parsePythonLiteral("__import__('os').system('x')")).toThrow();
    expect(() => parsePythonLiteral("{'a': 1} + 2")).toThrow();
  });
  it("rejects unterminated input", () => {
    expect(() => parsePythonLiteral("{'a': [1, 2")).toThrow();
    expect(() => parsePythonLiteral("{'a': 'x")).toThrow();
  });
});

describe("parseAlog", () => {
  const log = parseAlog(synthAlog(), "synth.alog");

  it("maps events and times relative to charge", () => {
    expect(log.rows[0][0]).toBe(0);
    expect(log.firstCrack).toBe(320);
    expect(log.roastEnd).toBe(600);
    expect(log.developmentPercent).toBe(18.5);
    expect(log.name).toBe("synth (Synth ethiopia)");
    expect(log.header.roast_date).toBe("2026-03-05");
    expect(log.header.reference_load_size).toBe("100");
    expect(log.aborted).toBe(false);
  });

  it("feeds phases (dry end from the DRY END index) and DTR", () => {
    const p = computePhases(log);
    expect(p.dryEnd).toBeCloseTo(150, 0);
    expect(p.dtr).toBeCloseTo(280 / 600, 2);
  });

  it("computes RoR in C/min from BT", () => {
    const mid = log.rows.find((r) => r[0] === 100)!;
    expect(mid[6]).toBeCloseTo(30, 0);
  });

  it("converts Fahrenheit and kg weights", () => {
    const f = synthAlog().replace("'mode': 'C'", "'mode': 'F'").replace("[100.0, 85.0, 'g']", "[0.1, 0.08, 'Kg']");
    const l = parseAlog(f, "f.alog");
    expect(l.rows[0][3]).toBeCloseTo(((90 - 32) * 5) / 9, 3);
    expect(l.header.reference_load_size).toBe("100");
  });

  it("falls back to computed times when timeindex is empty", () => {
    const l = parseAlog(
      synthAlog().replace("'timeindex': [10, 160, 330, 0, 0, 0, 610, 0]", "'timeindex': [0,0,0,0,0,0,0,0]"),
      "c.alog",
    );
    expect(l.roastEnd).toBe(600);
  });

  it("runs the RoR event detector (crash after crack)", () => {
    const kinds = detectRorEvents(log).map((e) => e.kind);
    expect(kinds).not.toContain("surge");
  });

  it("throws on non-alog input", () => {
    expect(() => parseAlog("[1,2,3]", "x.alog")).toThrow();
    expect(() => parseAlog("{'timex': [1]}", "x.alog")).toThrow();
  });
});
