import { describe, expect, it } from "vitest";
import { kaffelogicNano7 } from "./kaffelogic";
import { adapterFor } from "./adapters";
import { diffSnapshots, type Snapshot } from "./sync";

const e = (size: number, mtimeMs = 1) => ({ size, mtimeMs });
const now = new Date("2026-01-01T00:00:00Z");

describe("diffSnapshots", () => {
  it("detects added, removed, changed profiles and new logs; ignores the rest", () => {
    const prev: Snapshot = {
      "roast-profiles/a.kpro": e(10),
      "roast-profiles/b.kpro": e(10),
      "roast-logs-archive/1.klog": e(5),
      ".sync_base": e(3),
    };
    const next: Snapshot = {
      "roast-profiles/a.kpro": e(11),
      "roast-profiles/c.kpro": e(10),
      "roast-logs-archive/1.klog": e(6),
      "roast-logs-archive/2.klog": e(5),
      ".sync_base": e(9),
    };
    const ev = diffSnapshots(prev, next, kaffelogicNano7, { serial: "S1", now });
    expect(ev.map((x) => [x.kind, x.file])).toEqual([
      ["log-added", "roast-logs-archive/2.klog"],
      ["profile-changed", "roast-profiles/a.kpro"],
      ["profile-removed", "roast-profiles/b.kpro"],
      ["profile-added", "roast-profiles/c.kpro"],
    ]);
    expect(ev[0].serial).toBe("S1");
    expect(ev[0].at).toBe(now.toISOString());
  });

  it("reports changed status keys", () => {
    const ev = diffSnapshots(
      { ".operational_status.json": e(1) },
      { ".operational_status.json": e(2) },
      kaffelogicNano7,
      { statusPrev: { stage: 0, level: 3 }, statusNext: { stage: 1, level: 3 } },
    );
    expect(ev).toHaveLength(1);
    expect(ev[0].detail?.changedKeys).toEqual(["stage"]);
  });

  it("prefers hashes when both present and yields nothing when identical", () => {
    const a: Snapshot = { "roast-profiles/a.kpro": { size: 1, mtimeMs: 1, hash: "x" } };
    const b: Snapshot = { "roast-profiles/a.kpro": { size: 1, mtimeMs: 2, hash: "x" } };
    expect(diffSnapshots(a, b, kaffelogicNano7)).toEqual([]);
  });

  it("adapterFor falls back to the Nano 7", () => {
    expect(adapterFor("nope").info.id).toBe("kaffelogic-nano7");
  });
});
