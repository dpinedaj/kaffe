import { describe, expect, it } from "vitest";
import { shortLine } from "./shortText";

describe("shortLine", () => {
  it("keeps a short text whole", () => {
    expect(shortLine("Changes stay on this device.")).toEqual({ short: "Changes stay on this device", truncated: false });
    expect(shortLine("Bluetooth scale")).toEqual({ short: "Bluetooth scale", truncated: false });
  });
  it("takes the first sentence", () => {
    const r = shortLine("Boils at 91 °C. Pour right off the boil.");
    expect(r.short).toBe("Boils at 91 °C");
    expect(r.truncated).toBe(true);
  });
  it("does not split on a decimal", () => {
    expect(shortLine("Ratio 1.5 is fine").short).toBe("Ratio 1.5 is fine");
  });
  it("cuts a long sentence at a word", () => {
    const r = shortLine("Hard, high-alkalinity water buffers the acids this cup is built on and flattens it a lot", 40);
    expect(r.short.endsWith("…")).toBe(true);
    expect(r.short.length).toBeLessThanOrEqual(40);
    expect(r.truncated).toBe(true);
  });
});
