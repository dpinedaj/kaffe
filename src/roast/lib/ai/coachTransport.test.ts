import { describe, expect, it, vi } from "vitest";
import { byokTransport } from "./coachTransport";

describe("byokTransport", () => {
  const ask = { question: "why?", context: { a: 1 }, intent: null, history: [] };

  it("calls the provider directly with the user's key and the browser header", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: "answer" }] }), { status: 200 }));
    const t = byokTransport({ provider: "anthropic", model: "", apiKey: "sk-test", baseUrl: "" }, f as unknown as typeof fetch);
    expect(await t.ask(ask)).toBe("answer");
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers["x-api-key"]).toBe("sk-test");
    expect(init.headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
    expect(init.body).toContain("why?");
  });

  it("throws the normalised provider error", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: "bad key" } }), { status: 401 }));
    const t = byokTransport({ provider: "openai", model: "m", apiKey: "k", baseUrl: "" }, f as unknown as typeof fetch);
    await expect(t.ask(ask)).rejects.toThrow("bad key");
  });

  it("reports provider and model in status", async () => {
    const t = byokTransport({ provider: "gemini", model: "gemini-x", apiKey: "k", baseUrl: "" });
    expect(await t.status()).toMatchObject({ enabled: true, provider: "Google Gemini", model: "gemini-x" });
  });
});
