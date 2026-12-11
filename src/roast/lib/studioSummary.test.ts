import { describe, expect, it } from "vitest";
import { beanSummary, flavorSummary, joinSummary, roastSummary, shortOrigin, zonesSummary } from "./studioSummary";

describe("studio summaries", () => {
  it("shortens origins", () => {
    expect(shortOrigin("Colombia — Antioquia / Eje C")).toBe("Colombia");
    expect(shortOrigin("Kenya")).toBe("Kenya");
  });
  it("summarises the bean", () => {
    expect(beanSummary({ origin: "Colombia — Antioquia", variety: "Castillo", process: "Washed", altitudeM: 1550 })).toBe(
      "Colombia · Castillo · washed · 1550 m",
    );
    expect(beanSummary({ origin: "Kenya", process: "Natural", altitudeM: 0 })).toBe("Kenya · natural");
  });
  it("summarises the roast", () => {
    expect(roastSummary({ style: "Light", level: 1.6, fcTemp: 205.2, plan: "Rest" })).toBe("Light · L1.6 · FC 205 °C · Rest");
  });
  it("summarises flavor and skips empty parts", () => {
    expect(flavorSummary({ flavors: ["Sweet", "Clean"], zones: "2 zones" })).toBe("Sweet, Clean · 2 zones");
    expect(flavorSummary({ flavors: [], zones: null })).toBe("");
    expect(joinSummary(["a", false, null, "", "b"])).toBe("a · b");
  });
  it("summarises zones with signed boosts", () => {
    expect(zonesSummary({ count: "2 zones", boosts: [2, -1] })).toBe("2 zones · +2, −1");
    expect(zonesSummary({ count: "No zones", boosts: [] })).toBe("No zones");
  });
});
