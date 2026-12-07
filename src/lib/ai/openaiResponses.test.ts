import { describe, expect, it } from "vitest";
import { buildInput, buildInstructions, extractErrorMessage, extractOutputText } from "./openaiResponses";

describe("openaiResponses helpers", () => {
  it("prefers output_text", () => {
    expect(extractOutputText({ output_text: "hi", output: [] })).toBe("hi");
  });
  it("concatenates output[].content[] output_text parts", () => {
    const data = {
      output: [
        { type: "reasoning" },
        { content: [{ type: "output_text", text: "a" }, { type: "refusal", text: "x" }] },
        { content: [{ type: "output_text", text: "b" }] },
      ],
    };
    expect(extractOutputText(data)).toBe("ab");
  });
  it("returns empty for junk", () => {
    expect(extractOutputText(null)).toBe("");
    expect(extractOutputText({})).toBe("");
  });
  it("extracts error messages with fallback", () => {
    expect(extractErrorMessage({ error: { message: "bad" } }, 401)).toBe("bad");
    expect(extractErrorMessage(null, 500)).toContain("500");
  });
  it("splits rules from input", () => {
    expect(buildInstructions()).toContain("intentPatch");
    const input = buildInput("why?", { a: 1 }, [], null);
    expect(input).toContain("why?");
    expect(input).not.toContain("Kaffelogic Nano");
  });
});
