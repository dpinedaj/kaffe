import { describe, expect, it } from "vitest";
import { agentLink, MAX_LINK_CHARS } from "./agentLinks";

describe("agentLink", () => {
  it("prefills ChatGPT and Claude with a short prompt, encoded", () => {
    expect(agentLink("chatgpt", "V60 & 1:16?")).toEqual({ url: "https://chatgpt.com/?q=V60%20%26%201%3A16%3F", prefilled: true });
    expect(agentLink("claude", "hola")).toEqual({ url: "https://claude.ai/new?q=hola", prefilled: true });
  });
  it("never prefills Gemini", () => {
    expect(agentLink("gemini", "hola")).toEqual({ url: "https://gemini.google.com/app", prefilled: false });
  });
  it("opens the plain site when the prompt is too long for a link, or empty", () => {
    const long = "é".repeat(MAX_LINK_CHARS); // each é encodes to 6 chars
    expect(agentLink("chatgpt", long)).toEqual({ url: "https://chatgpt.com/", prefilled: false });
    expect(agentLink("claude", "")).toEqual({ url: "https://claude.ai/new", prefilled: false });
  });
});
