import { AI_PROVIDERS, callProvider, type AiProviderId } from "./providers";
import { effectiveModel, type ByokConfig } from "./byok";
import { buildChatInput } from "./coachChat";
import type { CoachAsk, CoachReply, CoachTransport } from "./coachTypes";
import { sanitizeSources } from "./skills/sources";

const FALLBACK_SYSTEM = "You are Kaffe's coffee coach. Answer in short markdown and talk about coffee only.";

async function serverAskFull(req: CoachAsk): Promise<CoachReply> {
  const res = await fetch("/api/overlay-coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const body = (await res.json().catch(() => ({}))) as { text?: string; error?: string; sources?: unknown };
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return { text: body.text ?? "", sources: sanitizeSources(body.sources) };
}

/** Chat requests of the dev server (vite/overlay-coach.ts): the system prompt comes from the caller's skills. */
export const serverTransport: CoachTransport = {
  id: "server",
  async status() {
    const res = await fetch("/api/overlay-coach/status");
    const body = (await res.json().catch(() => ({}))) as {
      enabled?: boolean;
      reason?: string | null;
      provider?: string;
      model?: string;
      webSearch?: boolean;
    };
    const id = body.provider as AiProviderId | undefined;
    return {
      enabled: Boolean(body.enabled),
      reason: body.reason ?? null,
      provider: (id && AI_PROVIDERS[id]?.label) || body.provider || "",
      model: body.model ?? "",
      webSearch: body.webSearch === true,
    };
  },
  askFull: serverAskFull,
  async ask(req) {
    return (await serverAskFull(req)).text;
  },
};

export interface ByokOptions {
  fetchImpl?: typeof fetch;
  /** Builds the prompt for non-chat requests (the roast overlay coach). Chat requests never use it. */
  legacy?: (req: CoachAsk) => { instructions: string; input: string };
}

/** Calls the user's provider straight from the browser with their own key. */
export function byokTransport(cfg: ByokConfig, opts: ByokOptions = {}): CoachTransport {
  const provider = AI_PROVIDERS[cfg.provider];
  const model = effectiveModel(cfg);
  async function askFull(req: CoachAsk): Promise<CoachReply> {
    const searching = req.webSearch === true && provider.webSearch === true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), searching ? 120_000 : 60_000);
    try {
      const prompt =
        req.chat || !opts.legacy
          ? { instructions: req.system || FALLBACK_SYSTEM, input: buildChatInput(req.question, req.context, req.history) }
          : opts.legacy(req);
      const result = await callProvider(
        provider,
        { apiKey: cfg.apiKey, model, baseUrl: cfg.baseUrl },
        { ...prompt, json: !req.chat && Boolean(opts.legacy), webSearch: searching },
        { browser: true, signal: controller.signal, fetchImpl: opts.fetchImpl },
      );
      if (!result.ok) throw new Error(result.error);
      return { text: result.text, sources: result.sources ?? [] };
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    id: "byok",
    async status() {
      return { enabled: true, reason: null, provider: provider.label, model, webSearch: provider.webSearch === true };
    },
    askFull,
    async ask(req) {
      return (await askFull(req)).text;
    },
  };
}
