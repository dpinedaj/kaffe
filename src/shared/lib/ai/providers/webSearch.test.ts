import { describe, expect, it, vi } from "vitest";
import { AI_PROVIDERS, callProvider } from "./index";

const cfg = { apiKey: "k", model: "m" };
const prompt = { instructions: "i", input: "q" };

describe("web search", () => {
  it("is offered only where the current API documents a tool", () => {
    expect(AI_PROVIDERS.openai.webSearch).toBe(true);
    expect(AI_PROVIDERS.anthropic.webSearch).toBe(true);
    expect(AI_PROVIDERS.gemini.webSearch).toBeUndefined();
    expect(AI_PROVIDERS["openai-compatible"].webSearch).toBeUndefined();
    expect(AI_PROVIDERS.nvidia.webSearch).toBeUndefined();
  });
  it("adds the tool only when asked", () => {
    const off = JSON.parse(AI_PROVIDERS.openai.buildRequest(cfg, prompt).init.body);
    const on = JSON.parse(AI_PROVIDERS.openai.buildRequest(cfg, { ...prompt, webSearch: true }).init.body);
    expect(off.tools).toBeUndefined();
    expect(on.tools).toEqual([{ type: "web_search" }]);
    const a = JSON.parse(AI_PROVIDERS.anthropic.buildRequest(cfg, { ...prompt, webSearch: true }).init.body);
    expect(a.tools[0]).toMatchObject({ type: "web_search_20250305", name: "web_search" });
    expect(JSON.parse(AI_PROVIDERS.anthropic.buildRequest(cfg, prompt).init.body).tools).toBeUndefined();
    expect(JSON.parse(AI_PROVIDERS.gemini.buildRequest(cfg, { ...prompt, webSearch: true }).init.body).tools).toBeUndefined();
  });
  it("reads OpenAI url_citation annotations into sources", async () => {
    const body = { output: [{ type: "web_search_call" }, { type: "message", content: [{ type: "output_text", text: "hi", annotations: [{ type: "url_citation", url: "https://a.example/x", title: "A" }, { type: "url_citation", url: "javascript:1", title: "bad" }] }] }] };
    const f = vi.fn(async () => new Response(JSON.stringify(body)));
    const r = await callProvider(AI_PROVIDERS.openai, cfg, { ...prompt, webSearch: true }, { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, text: "hi", sources: [{ title: "A", url: "https://a.example/x" }] });
  });
  it("reads Anthropic web_search_result_location citations into sources", async () => {
    const body = { content: [{ type: "server_tool_use" }, { type: "text", text: "yes", citations: [{ type: "web_search_result_location", url: "https://b.example/", title: "B" }] }] };
    const f = vi.fn(async () => new Response(JSON.stringify(body)));
    const r = await callProvider(AI_PROVIDERS.anthropic, cfg, { ...prompt, webSearch: true }, { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, text: "yes", sources: [{ title: "B", url: "https://b.example/" }] });
  });
  it("returns no sources when search was not requested", async () => {
    const body = { output_text: "t", output: [{ content: [{ annotations: [{ type: "url_citation", url: "https://a.example/", title: "A" }] }] }] };
    const f = vi.fn(async () => new Response(JSON.stringify(body)));
    const r = await callProvider(AI_PROVIDERS.openai, cfg, prompt, { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, text: "t" });
  });
});
