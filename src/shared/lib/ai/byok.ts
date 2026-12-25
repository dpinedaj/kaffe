import { AI_PROVIDERS, isProviderId, type AiProviderId } from "./providers";

/**
 * Bring-your-own-key settings. Stored only in this browser's localStorage, never sent
 * anywhere except the chosen provider. Absent unless the user opted in.
 */
export interface ByokConfig {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  baseUrl: string;
}

export const BYOK_STORAGE_KEY = "kaffe.ai.byok.v1";

export function parseByok(raw: string | null): ByokConfig | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<ByokConfig> | null;
    if (!o || !isProviderId(o.provider) || AI_PROVIDERS[o.provider].browser === "no") return null;
    const cfg: ByokConfig = {
      provider: o.provider,
      model: typeof o.model === "string" ? o.model.trim() : "",
      apiKey: typeof o.apiKey === "string" ? o.apiKey.trim() : "",
      baseUrl: typeof o.baseUrl === "string" ? o.baseUrl.trim() : "",
    };
    return byokProblem(cfg) ? null : cfg;
  } catch {
    return null;
  }
}

/** Which field is missing, or null when the config can be used. */
export function byokProblem(cfg: ByokConfig): "key" | "baseUrl" | "model" | null {
  const p = AI_PROVIDERS[cfg.provider];
  if (p.requiresKey && !cfg.apiKey) return "key";
  if (p.requiresBaseUrl && !/^https?:\/\/\S+$/i.test(cfg.baseUrl)) return "baseUrl";
  if (!(cfg.model || p.defaultModel)) return "model";
  return null;
}

export function effectiveModel(cfg: ByokConfig): string {
  return cfg.model || AI_PROVIDERS[cfg.provider].defaultModel;
}

/** Site data blocked: the key is kept here for this visit only. */
let session: ByokConfig | null = null;

export function loadByok(): ByokConfig | null {
  if (session) return session;
  try {
    return parseByok(localStorage.getItem(BYOK_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveByok(cfg: ByokConfig): void {
  try {
    localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
    session = null;
  } catch (e) {
    if ((e as Error)?.name !== "SecurityError") throw e;
    session = parseByok(JSON.stringify(cfg));
  }
}

export function forgetByok(): void {
  session = null;
  try {
    localStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}
