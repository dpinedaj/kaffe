import { describe, expect, it } from "vitest";
import type { BrewStep } from "../brewCatalogue";
import { rescaleSteps } from "./doseRescale";
import { retargetDetail } from "./detailGrams";

const p = (fromG: number, toG: number, detail: string, kind: BrewStep["kind"] = "pour"): BrewStep => ({ at: "0:00", title: "", detail, kind, fromG, toG, pourEndS: 30 });

describe("retargetDetail", () => {
  const base = [p(0, 45, "Pour 45 g to wet all the grounds.", "bloom"), p(45, 150, "Pour to 150 g in circles (105 g).")];
  const live = rescaleSteps(base, 1.2, "pour");
  it("rewrites own amounts after a rescale", () => {
    expect(retargetDetail(base[0].detail, base, live, 0)).toBe("Pour 54 g to wet all the grounds.");
    expect(retargetDetail(base[1].detail, base, live, 1)).toBe("Pour to 180 g in circles (126 g).");
  });
  it("follows a shifted pour", () => {
    const shifted = [base[0], { ...base[1], fromG: 60, toG: 140 }];
    expect(retargetDetail(base[1].detail, base, shifted, 1)).toBe("Pour to 140 g in circles (80 g).");
  });
  it("totals named in another step map through the pour targets; comma decimals and ml kept", () => {
    expect(retargetDetail("Bypass to 150ml, 62,5 g", base, live, -0)).toBe("Bypass to 180ml, 62,5 g");
    expect(retargetDetail("Total 150 g", base, live, 0)).toBe("Total 180 g");
  });
  it("no change: same text back; unrelated numbers stay", () => {
    expect(retargetDetail("Pour 45 g", base, base, 0)).toBe("Pour 45 g");
    expect(retargetDetail("Water at 93 C, 7 g", base, live, 0)).toBe("Water at 93 C, 7 g");
  });
});
