import { describe, expect, it } from "vitest";
import { shouldDismiss } from "./sheetDrag";

describe("shouldDismiss", () => {
  it("snaps back for a short slow drag", () => {
    expect(shouldDismiss(60, 600, 0.1)).toBe(false);
  });
  it("dismisses past 25% of height", () => {
    expect(shouldDismiss(150, 600, 0)).toBe(true);
    expect(shouldDismiss(149, 600, 0)).toBe(false);
  });
  it("dismisses on a fast flick", () => {
    expect(shouldDismiss(50, 600, 0.8)).toBe(true);
  });
  it("ignores tiny jitter even if fast", () => {
    expect(shouldDismiss(5, 600, 2)).toBe(false);
  });
  it("never dismisses on upward or empty drags", () => {
    expect(shouldDismiss(-100, 600, 2)).toBe(false);
    expect(shouldDismiss(100, 0, 2)).toBe(false);
  });
});
