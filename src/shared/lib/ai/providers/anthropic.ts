import { errorMessageField, type AiProvider } from "./types";

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MAX_TOKENS = 2048;

/** Anthropic Messages API. Browser calls need the `anthropic-dangerous-direct-browser-access` header. */
export const anthropicProvider: AiProvider = {
  id: "anthropic",
  label: "Anthropic",
  defaultModel: DEFAULT_ANTHROPIC_MODEL,
  requiresKey: true,
  requiresBaseUrl: false,
  browser: "yes",
  buildRequest(cfg, prompt, opts) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
    };
    if (opts?.browser) headers["anthropic-dangerous-direct-browser-access"] = "true";
    return {
      url: ANTHROPIC_URL,
      init: {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: MAX_TOKENS,
          system: prompt.json
            ? `${prompt.instructions}\nReturn only the JSON object, with no text before or after it.`
            : prompt.instructions,
          messages: [{ role: "user", content: prompt.input }],
        }),
      },
    };
  },
  parseText(data) {
    const content = (data as { content?: unknown } | null)?.content;
    if (!Array.isArray(content)) return "";
    let out = "";
    for (const block of content) {
      const b = block as { type?: unknown; text?: unknown };
      if (b?.type === "text" && typeof b.text === "string") out += b.text;
    }
    return out;
  },
  parseError(data, status) {
    return errorMessageField(data) ?? `Anthropic request failed (HTTP ${status}).`;
  },
};
