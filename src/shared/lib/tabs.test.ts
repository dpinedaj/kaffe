import { describe, expect, it } from "vitest";
import { nextTab } from "./tabs";

describe("nextTab", () => {
  it("moves between tabs with the arrow keys", () => {
    expect(nextTab(0, 4, "ArrowRight")).toBe(1);
    expect(nextTab(3, 4, "ArrowRight")).toBe(0);
    expect(nextTab(0, 4, "ArrowLeft")).toBe(3);
    expect(nextTab(2, 4, "Home")).toBe(0);
    expect(nextTab(2, 4, "End")).toBe(3);
    expect(nextTab(2, 4, "a")).toBe(2);
    expect(nextTab(0, 0, "ArrowRight")).toBe(0);
  });
});
