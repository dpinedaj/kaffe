/**
 * Provider-agnostic text generation. A provider only knows how to build one HTTP
 * request and how to read the reply; it has no roast or brew knowledge, so it can be
 * used by the dev server (vite/overlay-coach.ts) and by the browser (bring your own key).
 */

export type AiProviderId = "openai" | "anthropic" | "gemini" | "openai-compatible" | "nvidia";

export interface AiRequestConfig {
  apiKey: string;
  model: string;
  /** Only used by `openai-compatible` (for example http://localhost:11434/v1). */
  baseUrl?: string;
}

export interface AiPrompt {
  instructions: string;
  input: string;
  /** Ask the provider for a single JSON object. */
  json?: boolean;
}

export interface AiHttpRequest {
  url: string;
  init: { method: "POST"; headers: Record<string, string>; body: string };
}

export interface AiProvider {
  id: AiProviderId;
  label: string;
  /** Used when no model is configured. Empty means the user must pick one. */
  defaultModel: string;
  /** Whether the provider needs an API key (local servers may not). */
  requiresKey: boolean;
  requiresBaseUrl: boolean;
  /**
   * Whether a web page may call it directly: "yes" (CORS allowed, possibly with a header),
   * "depends" (the server the user points us at decides) or "no" (no CORS: dev server only).
   */
  browser: "yes" | "depends" | "no";
  /** Base URL used when AI_BASE_URL is not set (presets of the OpenAI-compatible provider). */
  defaultBaseUrl?: string;
  buildRequest(cfg: AiRequestConfig, prompt: AiPrompt, opts?: { browser?: boolean }): AiHttpRequest;
  /** Text from a successful response body; "" if none. */
  parseText(data: unknown): string;
  /** Human message from an error response body. */
  parseError(data: unknown, status: number): string;
}

export type AiResult = { ok: true; text: string } | { ok: false; error: string; status?: number };

export function errorMessageField(data: unknown): string | null {
  const msg = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof msg === "string" && msg ? msg : null;
}
