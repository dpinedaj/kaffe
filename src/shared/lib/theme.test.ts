import { describe, expect, it } from "vitest";
import { isThemePref, resolveTheme } from "./theme";

describe("theme", () => {
  it("resolves system by the OS preference", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
  it("an explicit choice ignores the OS preference", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("validates stored values", () => {
    expect(isThemePref("light")).toBe(true);
    expect(isThemePref("sepia")).toBe(false);
    expect(isThemePref(null)).toBe(false);
  });
});
