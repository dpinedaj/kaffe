import { describe, expect, it } from "vitest";
import { coachScreen, migrateRoastRoute } from "./roastRoute";

describe("roast routes", () => {
  it("keeps new names and migrates the old ones", () => {
    expect(migrateRoastRoute("plan")).toBe("plan");
    expect(migrateRoastRoute("studio")).toBe("plan");
    expect(migrateRoastRoute("overlay")).toBe("review");
    expect(migrateRoastRoute("live")).toBe("roast");
    expect(migrateRoastRoute("library")).toBe("library");
  });
  it("falls back to plan", () => {
    expect(migrateRoastRoute("nope")).toBe("plan");
    expect(migrateRoastRoute(null)).toBe("plan");
  });
  it("maps back to the coach screen names", () => {
    expect(coachScreen("plan")).toBe("studio");
    expect(coachScreen("review")).toBe("overlay");
    expect(coachScreen("roast")).toBe("live");
  });
});
