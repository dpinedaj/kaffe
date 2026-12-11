import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { openaiProvider } from "./openai";
import { nvidiaProvider, openaiCompatibleProvider } from "./openaiCompatible";
import type { AiPrompt, AiProvider, AiProviderId, AiRequestConfig, AiResult } from "./types";

export * from "./types";
export { DEFAULT_OPENAI_MODEL } from "./openai";

export const AI_PROVIDERS: Record<AiProviderId, AiProvider> = {
  openai: openaiProvider,
  anthropic: anthropicProvider,
  gemini: geminiProvider,
  "openai-compatible": openaiCompatibleProvider,
  nvidia: nvidiaProvider,
};

export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProviderId[];

export function isProviderId(v: unknown): v is AiProviderId {
  return typeof v === "string" && Object.hasOwn(AI_PROVIDERS, v);
}

/** Sends one prompt to a provider and normalises success and failure. Never throws. */
export async function callProvider(
  provider: AiProvider,
  cfg: AiRequestConfig,
  prompt: AiPrompt,
  opts: { browser?: boolean; signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<AiResult> {
  const { url, init } = provider.buildRequest(cfg, prompt, { browser: opts.browser });
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, { ...init, signal: opts.signal });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: provider.parseError(data, res.status), status: res.status };
    const sources = prompt.webSearch ? (provider.parseSources?.(data) ?? []) : [];
    return { ok: true, text: provider.parseText(data), ...(sources.length ? { sources } : {}) };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: `${provider.label} request timed out.` };
    }
    return { ok: false, error: `${provider.label} request failed.` };
  }
}
