import { sanitizeSources } from "../skills/sources";
import { errorMessageField, type AiProvider } from "./types";

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MAX_TOKENS = 2048;
/** Searches add result text to the context and a longer answer; room for both. */
const MAX_TOKENS_SEARCH = 4096;
const MAX_SEARCHES = 5;

/** Anthropic Messages API. Browser calls need the `anthropic-dangerous-direct-browser-access` header. */
export const anthropicProvider: AiProvider = {
  id: "anthropic",
  label: "Anthropic",
  defaultModel: DEFAULT_ANTHROPIC_MODEL,
  requiresKey: true,
  requiresBaseUrl: false,
  browser: "yes",
  webSearch: true,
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
          max_tokens: prompt.webSearch ? MAX_TOKENS_SEARCH : MAX_TOKENS,
          system: prompt.json
            ? `${prompt.instructions}\nReturn only the JSON object, with no text before or after it.`
            : prompt.instructions,
          messages: [{ role: "user", content: prompt.input }],
          // platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool: basic version, no dynamic filtering
          ...(prompt.webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: MAX_SEARCHES }] } : {}),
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
  /** `web_search_result_location` citations on text blocks. */
  parseSources(data) {
    const content = (data as { content?: unknown } | null)?.content;
    if (!Array.isArray(content)) return [];
    const out: unknown[] = [];
    for (const block of content) {
      const cites = (block as { citations?: unknown })?.citations;
      if (!Array.isArray(cites)) continue;
      for (const c of cites) out.push({ title: (c as { title?: unknown })?.title, url: (c as { url?: unknown })?.url });
    }
    return sanitizeSources(out);
  },
  parseError(data, status) {
    return errorMessageField(data) ?? `Anthropic request failed (HTTP ${status}).`;
  },
};
