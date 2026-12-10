import { AI_PROVIDERS, isProviderId } from "./index";
import type { AiProvider, AiProviderId } from "./types";

export interface AiConfig {
  provider: AiProvider;
  model: string;
  apiKey: string;
  baseUrl: string;
  /** Ask for JSON mode. AI_JSON_MODE=0 turns it off for local servers that reject response_format. */
  jsonMode: boolean;
  /** Null when ready; otherwise what the developer must fix in .env. */
  problem: string | null;
}

const KEY_VARS: Record<AiProviderId, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  "openai-compatible": "AI_API_KEY",
  nvidia: "NVIDIA_API_KEY",
};

const v = (env: Record<string, string>, k: string) => env[k]?.trim() ?? "";

/**
 * Resolves the server-side config from env vars (never VITE_-prefixed).
 * Model order: AI_MODEL_<TASK> > AI_MODEL > OPENAI_MODEL (openai only, backward compat) > provider default.
 */
export function resolveAiConfig(env: Record<string, string>, task?: string): AiConfig {
  const rawId = v(env, "AI_PROVIDER") || "openai";
  const unknown = !isProviderId(rawId);
  const provider = AI_PROVIDERS[unknown ? "openai" : rawId];
  const taskKey = task ? task.replace(/[^A-Za-z0-9]/g, "_").toUpperCase() : "";
  const model =
    (taskKey && v(env, `AI_MODEL_${taskKey}`)) ||
    v(env, "AI_MODEL") ||
    (provider.id === "openai" ? v(env, "OPENAI_MODEL") : "") ||
    provider.defaultModel;
  const apiKey = v(env, KEY_VARS[provider.id]);
  const baseUrl = v(env, "AI_BASE_URL") || provider.defaultBaseUrl || "";

  let problem: string | null = null;
  if (unknown) {
    problem = `Unknown AI_PROVIDER "${rawId}". Use one of: ${Object.keys(AI_PROVIDERS).join(", ")}.`;
  } else if (provider.requiresKey && !apiKey) {
    problem = `Set ${KEY_VARS[provider.id]} in .env (see .env.example) and restart npm run dev.`;
  } else if (provider.requiresBaseUrl && !baseUrl) {
    problem = "Set AI_BASE_URL in .env (for example http://localhost:11434/v1) and restart npm run dev.";
  } else if (!model) {
    problem = "Set AI_MODEL in .env for this provider and restart npm run dev.";
  }
  return { provider, model, apiKey, baseUrl, jsonMode: v(env, "AI_JSON_MODE") !== "0", problem };
}
