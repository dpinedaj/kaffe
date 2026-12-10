import { describe, expect, it } from "vitest";
import { byokProblem, effectiveModel, parseByok } from "./byok";

describe("byok config", () => {
  it("round-trips a valid config", () => {
    const cfg = parseByok(JSON.stringify({ provider: "anthropic", model: "", apiKey: " k ", baseUrl: "" }));
    expect(cfg).toEqual({ provider: "anthropic", model: "", apiKey: "k", baseUrl: "" });
    expect(effectiveModel(cfg!)).toBeTruthy();
  });
  it("rejects junk, unknown providers and missing keys", () => {
    expect(parseByok(null)).toBeNull();
    expect(parseByok("{")).toBeNull();
    expect(parseByok(JSON.stringify({ provider: "nope", apiKey: "k" }))).toBeNull();
    expect(parseByok(JSON.stringify({ provider: "openai", apiKey: "" }))).toBeNull();
  });
  it("openai-compatible needs a URL and a model, not a key", () => {
    const base = { provider: "openai-compatible" as const, model: "", apiKey: "", baseUrl: "" };
    expect(byokProblem(base)).toBe("baseUrl");
    expect(byokProblem({ ...base, baseUrl: "http://localhost:11434/v1" })).toBe("model");
    expect(byokProblem({ ...base, baseUrl: "http://localhost:11434/v1", model: "llama3" })).toBeNull();
  });
});
