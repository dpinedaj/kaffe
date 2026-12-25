import { describe, expect, it } from "vitest";
import { MAIL_SLOPE_MAX, defaultIntent, generateProfile, shareFlavorBudget } from "./generate";

describe("shareFlavorBudget", () => {
  it("leaves a single pick on its own 0–1 weight", () => {
    expect(shareFlavorBudget([{ id: "juicy", weight: 0.8 }])).toEqual([{ id: "juicy", weight: 0.8 }]);
    expect(shareFlavorBudget([{ id: "juicy", weight: 1 }])).toEqual([{ id: "juicy", weight: 1 }]);
  });

  it("splits two 100% picks to 50/50", () => {
    expect(shareFlavorBudget([
      { id: "lightSweet", weight: 1 },
      { id: "juicy", weight: 1 },
    ])).toEqual([
      { id: "lightSweet", weight: 0.5 },
      { id: "juicy", weight: 0.5 },
    ]);
  });

  it("keeps a 70/30 split", () => {
    const out = shareFlavorBudget([
      { id: "floral", weight: 0.7 },
      { id: "body", weight: 0.3 },
    ]);
    expect(out[0].weight).toBeCloseTo(0.7);
    expect(out[1].weight).toBeCloseTo(0.3);
  });
});

describe("Maillard slope cap", () => {
  it("never designs a Maillard slope above MAIL_SLOPE_MAX (Nano tracking limit)", () => {
    const g = generateProfile({
      ...defaultIntent(),
      originId: "colombia-narino",
      altitudeM: 2250,
      varietyId: "pink-bourbon",
      autoDensity: false,
      densityGL: 780,
      flavors: [
        { id: "bright", weight: 0.5 },
        { id: "floral", weight: 0.5 },
      ],
    });
    expect(MAIL_SLOPE_MAX).toBe(20);
    expect(g.mailSlope).toBeLessThanOrEqual(20);
  });
});

describe("first-crack estimate and taste goals", () => {
  // The science page, docs/ROAST-MODEL.md §3 and the changelog say this: change them together.
  it("moves about 2 °C lower for Floral than with no goal", () => {
    const none = generateProfile({ ...defaultIntent(), flavors: [] });
    const floral = generateProfile({ ...defaultIntent(), flavors: [{ id: "floral", weight: 1 }] });
    expect(floral.autoFirstCrackTemp - none.autoFirstCrackTemp).toBeCloseTo(-2, 0);
  });
});

describe("profile description", () => {
  const g = generateProfile(defaultIntent());

  it("states the DTR to dial in for firmware DTR mode", () => {
    expect(g.profile.description).toMatch(/DTR \d+\.\d % \(for "Dial in using DTR"\)/);
  });
});

describe("profile short name", () => {
  it("keeps accented letters as plain letters", () => {
    const g = generateProfile({ ...defaultIntent(), name: "Etiopía lavado claro" });
    expect(g.kproText).toMatch(/profile_short_name:Etiopia_lavado_cl/);
  });
});
