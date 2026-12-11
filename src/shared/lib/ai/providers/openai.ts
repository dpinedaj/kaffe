import { sanitizeSources } from "../skills/sources";
import { errorMessageField, type AiProvider } from "./types";

export const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
export const OPENAI_URL = "https://api.openai.com/v1/responses";

/** OpenAI Responses API. */
export const openaiProvider: AiProvider = {
  id: "openai",
  label: "OpenAI",
  defaultModel: DEFAULT_OPENAI_MODEL,
  requiresKey: true,
  requiresBaseUrl: false,
  browser: "yes",
  webSearch: true,
  buildRequest(cfg, prompt) {
    return {
      url: OPENAI_URL,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model,
          instructions: prompt.instructions,
          input: prompt.input,
          ...(prompt.json ? { text: { format: { type: "json_object" } } } : {}),
          // developers.openai.com/api/docs/guides/tools-web-search: tools: [{ type: "web_search" }]
          ...(prompt.webSearch ? { tools: [{ type: "web_search" }] } : {}),
        }),
      },
    };
  },
  /** `output_text`, else all output_text parts. */
  parseText(data) {
    if (!data || typeof data !== "object") return "";
    const d = data as { output_text?: unknown; output?: unknown };
    if (typeof d.output_text === "string") return d.output_text;
    if (!Array.isArray(d.output)) return "";
    let out = "";
    for (const item of d.output) {
      const content = (item as { content?: unknown })?.content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        const p = part as { type?: unknown; text?: unknown };
        if (p?.type === "output_text" && typeof p.text === "string") out += p.text;
      }
    }
    return out;
  },
  /** `url_citation` annotations on the output_text parts of message items. */
  parseSources(data) {
    const out: unknown[] = [];
    const output = (data as { output?: unknown } | null)?.output;
    if (!Array.isArray(output)) return [];
    for (const item of output) {
      const content = (item as { content?: unknown })?.content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        const ann = (part as { annotations?: unknown })?.annotations;
        if (!Array.isArray(ann)) continue;
        for (const a of ann) if ((a as { type?: unknown })?.type === "url_citation") out.push({ title: (a as { title?: unknown }).title, url: (a as { url?: unknown }).url });
      }
    }
    return sanitizeSources(out);
  },
  parseError(data, status) {
    return errorMessageField(data) ?? `OpenAI request failed (HTTP ${status}).`;
  },
};
