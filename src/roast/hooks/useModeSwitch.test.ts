import { describe, expect, it } from "vitest";
import { createScrollMemory, resolveSwitch } from "./useModeSwitch";

describe("mode switching", () => {
  it("remembers scroll per mode", () => {
    const m = createScrollMemory();
    m.save("plan", 640.4);
    m.save("review", 12);
    expect(m.get("plan")).toBe(640);
    expect(m.get("review")).toBe(12);
    expect(m.get("roast")).toBe(0);
  });
  it("ignores a switch to the current mode", () => {
    expect(resolveSwitch("plan", "plan")).toBeNull();
    expect(resolveSwitch("plan", "review")).toBe("review");
  });
});
