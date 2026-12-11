import { describe, expect, it } from "vitest";
import { pickAfterTab, ratePending, RATE_WINDOW_MS } from "./afterBrew";

describe("after brew", () => {
  it("opens on Taste until the refractometer has been used", () => {
    expect(pickAfterTab(null, 0)).toBe("taste");
    expect(pickAfterTab("extract", 0)).toBe("taste");
    expect(pickAfterTab("extract", 3)).toBe("extract");
    expect(pickAfterTab("taste", 3)).toBe("taste");
    expect(pickAfterTab("junk", 3)).toBe("taste");
  });
  it("keeps the Rate action for 12 h, until saved or dismissed", () => {
    const at = "2026-12-11T08:00:00.000Z";
    const t0 = Date.parse(at);
    expect(ratePending({ at }, new Date(t0 + 60_000))).toBe(true);
    expect(ratePending({ at }, new Date(t0 + RATE_WINDOW_MS + 1))).toBe(false);
    expect(ratePending({ at, done: true }, new Date(t0 + 60_000))).toBe(false);
    expect(ratePending(null)).toBe(false);
    expect(ratePending({ at }, new Date(t0 - 1000))).toBe(false);
  });
});
