import { errorMessageField, type AiProvider } from "./types";

/** Any server speaking OpenAI Chat Completions: Ollama, LM Studio, OpenRouter, vLLM... */
export const openaiCompatibleProvider: AiProvider = {
  id: "openai-compatible",
  label: "OpenAI-compatible (base URL)",
  defaultModel: "",
  requiresKey: false,
  requiresBaseUrl: true,
  browser: "depends",
  buildRequest(cfg, prompt) {
    const base = (cfg.baseUrl ?? "").trim().replace(/\/+$/, "");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    return {
      url: `${base}/chat/completions`,
      init: {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: "system", content: prompt.instructions },
            { role: "user", content: prompt.input },
          ],
          ...(prompt.json ? { response_format: { type: "json_object" } } : {}),
        }),
      },
    };
  },
  parseText(data) {
    const content = (data as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message
      ?.content;
    return typeof content === "string" ? content : "";
  },
  parseError(data, status) {
    return errorMessageField(data) ?? `AI request failed (HTTP ${status}).`;
  },
};

export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/**
 * NVIDIA NIM hosted API (build.nvidia.com, free tier with rate limits): a named preset of the
 * OpenAI-compatible provider. integrate.api.nvidia.com sends no CORS headers, so dev server only.
 */
export const nvidiaProvider: AiProvider = {
  ...openaiCompatibleProvider,
  id: "nvidia",
  label: "NVIDIA NIM",
  defaultModel: DEFAULT_NVIDIA_MODEL,
  requiresKey: true,
  requiresBaseUrl: false,
  browser: "no",
  defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
  buildRequest(cfg, prompt, opts) {
    return openaiCompatibleProvider.buildRequest(
      { ...cfg, baseUrl: cfg.baseUrl || "https://integrate.api.nvidia.com/v1" },
      prompt,
      opts,
    );
  },
};
