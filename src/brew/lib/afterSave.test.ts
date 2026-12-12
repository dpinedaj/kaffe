import { describe, expect, it } from "vitest";
import { cupLot, offerSaveCoffee } from "./afterSave";

describe("offerSaveCoffee", () => {
  it("offers it for a bag that is not a saved coffee", () => {
    expect(offerSaveCoffee({ usingBag: true, hasActiveCoffee: false })).toBe(true);
  });
  it("does not offer it for a saved coffee", () => {
    expect(offerSaveCoffee({ usingBag: true, hasActiveCoffee: true })).toBe(false);
  });
  it("does not offer it on the Profile tab", () => {
    expect(offerSaveCoffee({ usingBag: false, hasActiveCoffee: false })).toBe(false);
  });
});

describe("cupLot", () => {
  it("uses the coffee saved with the cup", () => {
    expect(cupLot({ savedCoffeeId: "abc", lotKey: "bag:-:-:medium" })).toBe("coffee:abc");
  });
  it("keeps the page lot otherwise", () => {
    expect(cupLot({ lotKey: "library:7" })).toBe("library:7");
  });
});
