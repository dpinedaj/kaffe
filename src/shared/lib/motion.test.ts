import { afterEach, describe, expect, it, vi } from "vitest";
import { prefersReducedMotion, smoothBehavior } from "./motion";

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("window", {
    matchMedia: (q: string) => ({ matches: reduce && q.includes("prefers-reduced-motion") }),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("motion", () => {
  it("is false without a window", () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(smoothBehavior()).toBe("smooth");
  });
  it("is smooth when motion is allowed", () => {
    mockMatchMedia(false);
    expect(prefersReducedMotion()).toBe(false);
    expect(smoothBehavior()).toBe("smooth");
  });
  it("is auto under reduced motion", () => {
    mockMatchMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(smoothBehavior()).toBe("auto");
  });
});
