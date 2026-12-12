import { describe, expect, it } from "vitest";
import { keyboardInset } from "./keyboard";

describe("keyboardInset", () => {
  it("is 0 with no keyboard", () => expect(keyboardInset(844, 844, 0)).toBe(0));
  it("ignores a collapsing URL bar", () => expect(keyboardInset(844, 790, 0)).toBe(0));
  it("measures an open keyboard", () => expect(keyboardInset(844, 508, 0)).toBe(336));
  it("subtracts the visual viewport's scroll offset", () => expect(keyboardInset(844, 508, 100)).toBe(236));
  it("does not read a zoomed-in page as a taller keyboard", () => {
    // iOS zoomed 1.25× into a field with a 336 px keyboard open: the visible area is 508 / 1.25 tall and panned.
    expect(keyboardInset(844, 508 / 1.25, 220, 1.25)).toBe(336);
    expect(keyboardInset(844, 844 / 1.5, 300, 1.5)).toBe(0);
  });
});
