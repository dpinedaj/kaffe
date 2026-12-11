import { loadByok, type ByokConfig } from "../../../shared/lib/ai/byok";
import { byokTransport as sharedByok, serverTransport } from "../../../shared/lib/ai/coachTransport";
import type { CoachTransport } from "../../../shared/lib/ai/coachTypes";
import { buildInput, buildInstructions } from "./coachPrompt";

export type { CoachAsk, CoachStatus, CoachTransport } from "../../../shared/lib/ai/coachTypes";
export { serverTransport };

/** The browser-key transport, plus the overlay coach's JSON prompt for non-chat requests. */
export function byokTransport(cfg: ByokConfig, fetchImpl?: typeof fetch): CoachTransport {
  return sharedByok(cfg, {
    fetchImpl,
    legacy: (req) => ({ instructions: buildInstructions(), input: buildInput(req.question, req.context, req.history, req.intent) }),
  });
}

/** True when a model could answer: the dev server build, or a key saved in this browser. */
export function isAiConfigured(): boolean {
  return import.meta.env.DEV || loadByok() !== null;
}

/**
 * The transport to use right now, or null when AI is off. Dev prefers the server coach when it is
 * configured; otherwise the browser key. Never throws.
 */
export async function resolveCoachTransport(
  opts: { dev?: boolean; byok?: ByokConfig | null; server?: CoachTransport } = {},
): Promise<CoachTransport | null> {
  const dev = opts.dev ?? import.meta.env.DEV;
  const server = opts.server ?? serverTransport;
  if (dev) {
    try {
      if ((await server.status()).enabled) return server;
    } catch {
      /* server coach not running */
    }
  }
  const byok = opts.byok === undefined ? loadByok() : opts.byok;
  return byok ? byokTransport(byok) : null;
}
