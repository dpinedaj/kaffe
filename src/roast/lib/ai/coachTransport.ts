import { AI_PROVIDERS, callProvider, type AiProviderId } from "../../../shared/lib/ai/providers";
import { effectiveModel, type ByokConfig } from "../../../shared/lib/ai/byok";
import { buildInput, buildInstructions } from "./coachPrompt";

/**
 * How the AI panel reaches a model. The panel only talks to this interface:
 * - "server": the dev-only Vite endpoint (key in .env, never in the browser)
 * - "byok":   the user's own key, sent straight from this browser to the provider
 */
export interface CoachStatus {
  enabled: boolean;
  reason: string | null;
  provider: string;
  model: string;
}

export interface CoachAsk {
  question: string;
  context: unknown;
  intent: unknown;
  history: unknown;
  /** Optional task name; the dev server maps it to AI_MODEL_<TASK>. */
  task?: string;
}

export interface CoachTransport {
  id: "server" | "byok";
  status(): Promise<CoachStatus>;
  /** Raw model text (parse with parseCoachReply). Throws Error with a readable message. */
  ask(req: CoachAsk): Promise<string>;
}

export const serverTransport: CoachTransport = {
  id: "server",
  async status() {
    const res = await fetch("/api/overlay-coach/status");
    const body = (await res.json().catch(() => ({}))) as {
      enabled?: boolean;
      reason?: string | null;
      provider?: string;
      model?: string;
    };
    const id = body.provider as AiProviderId | undefined;
    return {
      enabled: Boolean(body.enabled),
      reason: body.reason ?? null,
      provider: (id && AI_PROVIDERS[id]?.label) || body.provider || "",
      model: body.model ?? "",
    };
  },
  async ask(req) {
    const res = await fetch("/api/overlay-coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const body = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body.text ?? "";
  },
};

export function byokTransport(cfg: ByokConfig, fetchImpl?: typeof fetch): CoachTransport {
  const provider = AI_PROVIDERS[cfg.provider];
  const model = effectiveModel(cfg);
  return {
    id: "byok",
    async status() {
      return { enabled: true, reason: null, provider: provider.label, model };
    },
    async ask(req) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60_000);
      try {
        const result = await callProvider(
          provider,
          { apiKey: cfg.apiKey, model, baseUrl: cfg.baseUrl },
          {
            instructions: buildInstructions(),
            input: buildInput(req.question, req.context, req.history, req.intent),
            json: true,
          },
          { browser: true, signal: controller.signal, fetchImpl },
        );
        if (!result.ok) throw new Error(result.error);
        return result.text;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
