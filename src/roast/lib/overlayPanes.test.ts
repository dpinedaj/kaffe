import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { overlaySeries } from "./overlayPanes";
import { parseKpro } from "../../shared/lib/kpro";
import { trackFromProfile } from "./overlay";

describe("overlaySeries", () => {
  it("gives a design track its bean and RoR curves and no actuals", () => {
    const text = readFileSync("public/examples/example-profile-a.kpro", "utf8");
    const track = trackFromProfile("a", parseKpro(text, "a.kpro"), "#fff");
    const { series, tMax } = overlaySeries([track]);
    expect(series[0].design.length).toBeGreaterThan(10);
    expect(series[0].rorDesign.length).toBeGreaterThan(10);
    expect(series[0].actual).toHaveLength(0);
    expect(tMax).toBeGreaterThan(300);
  });
});
