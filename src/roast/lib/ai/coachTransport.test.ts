import { describe, expect, it, vi } from "vitest";
import { byokTransport, resolveCoachTransport } from "./coachTransport";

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

describe("resolveCoachTransport", () => {
  const off = { id: "server" as const, status: async () => ({ enabled: false, reason: null, provider: "", model: "" }), ask: async () => "", askFull: async () => ({ text: "", sources: [] }) };
  it("is null with AI off (no dev server, no key)", async () => {
    expect(await resolveCoachTransport({ dev: false, byok: null, server: off })).toBeNull();
    expect(await resolveCoachTransport({ dev: true, byok: null, server: off })).toBeNull();
  });
  it("prefers a configured dev server, else the browser key", async () => {
    const on = { ...off, status: async () => ({ enabled: true, reason: null, provider: "x", model: "y" }) };
    expect(await resolveCoachTransport({ dev: true, byok: null, server: on })).toBe(on);
    const byok = { provider: "openai" as const, model: "", apiKey: "k", baseUrl: "" };
    expect((await resolveCoachTransport({ dev: false, byok, server: on }))?.id).toBe("byok");
  });
});
