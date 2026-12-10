import { describe, expect, it } from "vitest";
import { buildInput, buildInstructions } from "./coachPrompt";

describe("coach prompt", () => {
  it("splits rules from input", () => {
    expect(buildInstructions()).toContain("intentPatch");
    const input = buildInput("why?", { a: 1 }, [], null);
    expect(input).toContain("why?");
    expect(input).not.toContain("Kaffelogic Nano");
  });
});
