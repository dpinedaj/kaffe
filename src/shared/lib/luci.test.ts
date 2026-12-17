import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";
import { es } from "../../i18n/es";
import { LUCI_POSES, LUCI_SCENES, luciMarkup, poseStyle } from "../components/luci/luciRig";
import { atHome, clampOffset, luciTipKey, type LuciScreen } from "./luci";

describe("Luci", () => {
  it("keeps a carried Luci on screen and never past the corner", () => {
    const corner = { x: 300, y: 600 };
    expect(clampOffset({ dx: -1000, dy: -1000 }, corner, 8)).toEqual({ dx: -292, dy: -592 });
    expect(clampOffset({ dx: 50, dy: 40 }, corner, 8)).toEqual({ dx: 0, dy: 0 });
    expect(clampOffset({ dx: -10.4, dy: -20.6 }, corner, 8)).toEqual({ dx: -10, dy: -21 });
    expect(atHome(clampOffset({ dx: 5, dy: 5 }, corner))).toBe(true);
  });

  it("has a tip in both languages for every screen", () => {
    const screens: LuciScreen[] = ["brew", "plan", "roast", "review", "library", "science"];
    for (const sc of screens) {
      expect(en[luciTipKey(sc)]).toBeTruthy();
      expect(es[luciTipKey(sc)]).toBeTruthy();
    }
  });

  it("draws every pose and scene with each part styled", () => {
    const parts = [...luciMarkup("t").matchAll(/data-part="([a-zA-Z]+)"/g)].map((m) => m[1]);
    expect(parts.length).toBeGreaterThan(20);
    for (const pose of [...LUCI_POSES, ...LUCI_SCENES]) {
      const st = poseStyle(pose);
      expect(Object.keys(st).sort()).toEqual([...new Set(parts)].sort());
      expect(luciMarkup("t", pose)).toContain('data-part="root"');
    }
  });
});
