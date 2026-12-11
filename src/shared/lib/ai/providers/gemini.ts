import { errorMessageField, type AiProvider } from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Google Gemini generateContent API (key sent in a header, not the URL). */
export const geminiProvider: AiProvider = {
  id: "gemini",
  label: "Google Gemini",
  defaultModel: DEFAULT_GEMINI_MODEL,
  requiresKey: true,
  requiresBaseUrl: false,
  browser: "yes",
  buildRequest(cfg, prompt) {
    return {
      url: `${BASE}/${encodeURIComponent(cfg.model)}:generateContent`,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.instructions }] },
          contents: [{ role: "user", parts: [{ text: prompt.input }] }],
          ...(prompt.json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
        }),
      },
    };
  },
  parseText(data) {
    const parts = (data as { candidates?: { content?: { parts?: unknown } }[] } | null)?.candidates?.[0]?.content
      ?.parts;
    if (!Array.isArray(parts)) return "";
    let out = "";
    for (const part of parts) {
      const p = part as { text?: unknown; thought?: unknown };
      if (typeof p?.text === "string" && !p.thought) out += p.text;
    }
    return out;
  },
  parseError(data, status) {
    return errorMessageField(data) ?? `Gemini request failed (HTTP ${status}).`;
  },
};
