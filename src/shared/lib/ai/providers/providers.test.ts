import { describe, expect, it, vi } from "vitest";
import { AI_PROVIDERS, callProvider, isProviderId, type AiPrompt } from "./index";
import { resolveAiConfig } from "./config";

const prompt: AiPrompt = { instructions: "SYS", input: "USER", json: true };

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("openai provider", () => {
  const p = AI_PROVIDERS.openai;
  it("builds a Responses request", () => {
    const r = p.buildRequest({ apiKey: "k", model: "m" }, prompt);
    expect(r.url).toBe("https://api.openai.com/v1/responses");
    expect(r.init.headers.Authorization).toBe("Bearer k");
    expect(JSON.parse(r.init.body)).toEqual({
      model: "m",
      instructions: "SYS",
      input: "USER",
      text: { format: { type: "json_object" } },
    });
  });
  it("prefers output_text, else concatenates output_text parts", () => {
    expect(p.parseText({ output_text: "hi", output: [] })).toBe("hi");
    expect(
      p.parseText({
        output: [
          { type: "reasoning" },
          { content: [{ type: "output_text", text: "a" }, { type: "refusal", text: "x" }] },
          { content: [{ type: "output_text", text: "b" }] },
        ],
      }),
    ).toBe("ab");
    expect(p.parseText(null)).toBe("");
    expect(p.parseText({})).toBe("");
  });
  it("extracts error messages with fallback", () => {
    expect(p.parseError({ error: { message: "bad" } }, 401)).toBe("bad");
    expect(p.parseError(null, 500)).toContain("500");
  });
});

describe("anthropic provider", () => {
  const p = AI_PROVIDERS.anthropic;
  it("builds a Messages request, with the browser header only in the browser", () => {
    const server = p.buildRequest({ apiKey: "k", model: "m" }, prompt);
    expect(server.url).toBe("https://api.anthropic.com/v1/messages");
    expect(server.init.headers["x-api-key"]).toBe("k");
    expect(server.init.headers["anthropic-version"]).toBe("2023-06-01");
    expect(server.init.headers["anthropic-dangerous-direct-browser-access"]).toBeUndefined();
    const body = JSON.parse(server.init.body);
    expect(body.model).toBe("m");
    expect(body.max_tokens).toBeGreaterThan(0);
    expect(body.system).toContain("SYS");
    expect(body.messages).toEqual([{ role: "user", content: "USER" }]);
    const browser = p.buildRequest({ apiKey: "k", model: "m" }, prompt, { browser: true });
    expect(browser.init.headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
  });
  it("joins text blocks and skips others", () => {
    expect(p.parseText({ content: [{ type: "thinking" }, { type: "text", text: "a" }, { type: "text", text: "b" }] })).toBe("ab");
    expect(p.parseText({})).toBe("");
  });
  it("reads errors", () => {
    expect(p.parseError({ type: "error", error: { type: "x", message: "nope" } }, 401)).toBe("nope");
    expect(p.parseError(null, 529)).toContain("529");
  });
});

describe("gemini provider", () => {
  const p = AI_PROVIDERS.gemini;
  it("builds a generateContent request with the key in a header", () => {
    const r = p.buildRequest({ apiKey: "k", model: "gemini-x" }, prompt);
    expect(r.url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent");
    expect(r.url).not.toContain("k=");
    expect(r.init.headers["x-goog-api-key"]).toBe("k");
    const body = JSON.parse(r.init.body);
    expect(body.systemInstruction.parts[0].text).toBe("SYS");
    expect(body.contents[0].parts[0].text).toBe("USER");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });
  it("joins candidate parts, skipping thoughts", () => {
    expect(
      p.parseText({ candidates: [{ content: { parts: [{ text: "t", thought: true }, { text: "a" }, { text: "b" }] } }] }),
    ).toBe("ab");
    expect(p.parseText({ candidates: [] })).toBe("");
  });
  it("reads errors", () => {
    expect(p.parseError({ error: { code: 400, message: "API key not valid" } }, 400)).toBe("API key not valid");
    expect(p.parseError(undefined, 503)).toContain("503");
  });
});

describe("openai-compatible provider", () => {
  const p = AI_PROVIDERS["openai-compatible"];
  it("builds a chat completions request on the base URL, key optional", () => {
    const r = p.buildRequest({ apiKey: "", model: "llama3", baseUrl: "http://localhost:11434/v1/" }, prompt);
    expect(r.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(r.init.headers.Authorization).toBeUndefined();
    const body = JSON.parse(r.init.body);
    expect(body.messages).toEqual([
      { role: "system", content: "SYS" },
      { role: "user", content: "USER" },
    ]);
    expect(body.response_format).toEqual({ type: "json_object" });
    const withKey = p.buildRequest({ apiKey: "k", model: "m", baseUrl: "https://openrouter.ai/api/v1" }, prompt);
    expect(withKey.init.headers.Authorization).toBe("Bearer k");
  });
  it("reads the first choice", () => {
    expect(p.parseText({ choices: [{ message: { content: "ok" } }] })).toBe("ok");
    expect(p.parseText({ choices: [] })).toBe("");
    expect(p.parseError({ error: { message: "m" } }, 400)).toBe("m");
  });
});

describe("nvidia provider (OpenAI-compatible preset)", () => {
  const p = AI_PROVIDERS.nvidia;
  it("defaults to the NVIDIA base URL and sends the bearer key", () => {
    const r = p.buildRequest({ apiKey: "nvapi-x", model: "m" }, prompt);
    expect(r.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(r.init.headers.Authorization).toBe("Bearer nvapi-x");
    expect(p.parseText({ choices: [{ message: { content: "ok" } }] })).toBe("ok");
    expect(p.browser).toBe("no");
  });
  it("resolves NVIDIA_API_KEY, default URL and AI_BASE_URL override", () => {
    expect(resolveAiConfig({ AI_PROVIDER: "nvidia" }).problem).toContain("NVIDIA_API_KEY");
    const c = resolveAiConfig({ AI_PROVIDER: "nvidia", NVIDIA_API_KEY: "nvapi-x" });
    expect(c.problem).toBeNull();
    expect(c.baseUrl).toBe("https://integrate.api.nvidia.com/v1");
    expect(c.model).toBe(p.defaultModel);
    expect(resolveAiConfig({ AI_PROVIDER: "nvidia", NVIDIA_API_KEY: "k", AI_BASE_URL: "http://x/v1" }).baseUrl).toBe("http://x/v1");
  });
  it("calls the endpoint through callProvider", async () => {
    const f = fakeFetch(200, { choices: [{ message: { content: "hi" } }] });
    const r = await callProvider(p, { apiKey: "k", model: "m" }, prompt, { fetchImpl: f });
    expect(r).toEqual({ ok: true, text: "hi" });
  });
});

describe("callProvider (fetch mocked)", () => {
  it("returns text on success", async () => {
    const f = fakeFetch(200, { content: [{ type: "text", text: "hello" }] });
    const r = await callProvider(AI_PROVIDERS.anthropic, { apiKey: "k", model: "m" }, prompt, { fetchImpl: f });
    expect(r).toEqual({ ok: true, text: "hello" });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("normalises upstream errors", async () => {
    const f = fakeFetch(401, { error: { message: "invalid x-api-key" } });
    const r = await callProvider(AI_PROVIDERS.anthropic, { apiKey: "k", model: "m" }, prompt, { fetchImpl: f });
    expect(r).toEqual({ ok: false, error: "invalid x-api-key", status: 401 });
  });
  it("normalises network failures and timeouts", async () => {
    const boom = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const r = await callProvider(AI_PROVIDERS.gemini, { apiKey: "k", model: "m" }, prompt, { fetchImpl: boom });
    expect(r).toEqual({ ok: false, error: "Google Gemini request failed." });
    const abort = vi.fn(async () => {
      throw Object.assign(new Error("x"), { name: "AbortError" });
    }) as unknown as typeof fetch;
    const t = await callProvider(AI_PROVIDERS.openai, { apiKey: "k", model: "m" }, prompt, { fetchImpl: abort });
    expect(t).toEqual({ ok: false, error: "OpenAI request timed out." });
  });
});

describe("resolveAiConfig", () => {
  it("defaults to OpenAI and keeps OPENAI_MODEL working", () => {
    const c = resolveAiConfig({ OPENAI_API_KEY: "k", OPENAI_MODEL: "gpt-x" });
    expect(c.provider.id).toBe("openai");
    expect(c.model).toBe("gpt-x");
    expect(c.problem).toBeNull();
  });
  it("AI_MODEL beats OPENAI_MODEL; per-task beats AI_MODEL", () => {
    const env = { OPENAI_API_KEY: "k", OPENAI_MODEL: "old", AI_MODEL: "base", AI_MODEL_TIPS: "cheap" };
    expect(resolveAiConfig(env).model).toBe("base");
    expect(resolveAiConfig(env, "tips").model).toBe("cheap");
    expect(resolveAiConfig(env, "analysis").model).toBe("base");
  });
  it("ignores OPENAI_MODEL for other providers", () => {
    const c = resolveAiConfig({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", OPENAI_MODEL: "gpt-x" });
    expect(c.provider.id).toBe("anthropic");
    expect(c.model).toBe(AI_PROVIDERS.anthropic.defaultModel);
  });
  it("names the missing variable for the selected provider", () => {
    expect(resolveAiConfig({ AI_PROVIDER: "gemini" }).problem).toContain("GEMINI_API_KEY");
    expect(resolveAiConfig({ AI_PROVIDER: "anthropic" }).problem).toContain("ANTHROPIC_API_KEY");
    expect(resolveAiConfig({}).problem).toContain("OPENAI_API_KEY");
  });
  it("requires base URL and model for openai-compatible, but no key", () => {
    expect(resolveAiConfig({ AI_PROVIDER: "openai-compatible" }).problem).toContain("AI_BASE_URL");
    expect(resolveAiConfig({ AI_PROVIDER: "openai-compatible", AI_BASE_URL: "http://x/v1" }).problem).toContain("AI_MODEL");
    const ok = resolveAiConfig({ AI_PROVIDER: "openai-compatible", AI_BASE_URL: "http://x/v1", AI_MODEL: "m" });
    expect(ok.problem).toBeNull();
  });
  it("rejects an unknown provider", () => {
    expect(resolveAiConfig({ AI_PROVIDER: "nope" }).problem).toContain("Unknown AI_PROVIDER");
    expect(isProviderId("toString")).toBe(false);
  });
});
