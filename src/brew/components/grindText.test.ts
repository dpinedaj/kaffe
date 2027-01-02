import { describe, expect, it } from "vitest";
import { resolveGrindSetting } from "../lib/grinders";
import { localClicks, stepped } from "./grindText";

describe("the words around your setting", () => {
  it("names the number one press leads to, and stays put at the burr-safe stop", () => {
    const base = resolveGrindSetting("comandante-c40", "v60", "medium", { correction: { d: 0 } })!;
    expect(stepped(base, { d: 0 }, 1)).toBe(Math.round(base.at) + 1);
    expect(stepped(base, { d: 0 }, -1)).toBe(Math.round(base.at) - 1);
    const held = resolveGrindSetting("timemore-c3s-pro", "v60", "medium", { correction: { d: -500 } })!;
    expect(stepped(held, { d: -500 }, -1)).toBe(held.at);
    expect(stepped(held, { d: -500 }, 1)).toBe(held.at + 1);
  });

  it("reads clics in Spanish only", () => {
    expect(localClicks("24 clicks · 15–25", "es")).toBe("24 clics · 15–25");
    expect(localClicks("24 clicks · 15–25", "en")).toBe("24 clicks · 15–25");
  });
});
