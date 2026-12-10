import { describe, expect, it } from "vitest";
import { snapshotFromIntent, snapshotFromKpro } from "../../brew/lib/brewCatalogue";
import { parseKpro } from "../../shared/lib/kpro";
import { defaultIntent, generateProfile } from "./generate";

// Brew reads the roast (Generate output, .kpro files). Lives under roast/ so brew/ never imports roast/.
describe("snapshotFromKpro", () => {
  it("reads style, brew, Rest, flavors and altitude from a Kaffe file", () => {
    const gen = generateProfile({
      ...defaultIntent(),
      altitudeM: 1800,
      drinkPlan: "rest",
      roastStyle: "light",
      brew: "filter",
      flavors: [{ id: "lightSweet", weight: 1 }, { id: "juicy", weight: 1 }],
    });
    const snap = snapshotFromKpro(parseKpro(gen.kproText, gen.profile.fileName));
    expect(snap.roastStyle).toBe("light");
    expect(snap.brew).toBe("filter");
    expect(snap.drinkPlan).toBe("rest");
    expect(snap.process).toBe("washed");
    expect(snap.farmAltitudeM).toBe(1800);
    expect(snap.flavors).toEqual(expect.arrayContaining(["lightSweet", "juicy"]));
    expect(snap.level).toBeCloseTo(1.6, 1);
  });

  it("flags RTD from the description", () => {
    const gen = generateProfile({ ...defaultIntent(), drinkPlan: "rtd" });
    const snap = snapshotFromKpro(parseKpro(gen.kproText, gen.profile.fileName));
    expect(snap.drinkPlan).toBe("rtd");
  });
});

describe("snapshotFromIntent", () => {
  it("uses the same density class as Generate for a Generate roast", () => {
    const intent = { ...defaultIntent(), originId: "colombia-antioquia", varietyId: "chiroso", altitudeM: 1550 };
    const out = generateProfile(intent);
    expect(snapshotFromIntent(intent, "x").densityClass).toBe(out.densityClass);
  });
});
