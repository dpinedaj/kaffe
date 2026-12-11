import { applyIntentPatch, parseCoachReply, type OverlayCoachChatTurn } from "./overlayCoach";
import { buildInput, buildInstructions } from "./coachPrompt";
import { AGENT_DEFAULT_QUESTION } from "../../../shared/lib/ai/coachChat";
import type { RoastIntent } from "../generate";

export { AGENT_DEFAULT_QUESTION };

/** The whole prompt for an outside agent (instructions + context), so no key or network is needed in Kaffe. */
export function buildAgentPrompt(args: {
  question?: string;
  context: unknown;
  intent: unknown;
  history?: OverlayCoachChatTurn[];
}): string {
  return [
    buildInstructions(),
    "",
    "---",
    "",
    buildInput(args.question?.trim() || AGENT_DEFAULT_QUESTION, args.context, args.history ?? [], args.intent),
  ].join("\n");
}

/** One path for live replies and pasted ones: parse, then validate the patch against the current intent. */
export function readCoachReply(raw: string, base: RoastIntent): { feedback: string; proposal: RoastIntent | null } {
  const parsed = parseCoachReply(raw);
  return {
    feedback: parsed.feedback,
    proposal: parsed.intentPatch ? applyIntentPatch(base, parsed.intentPatch) : null,
  };
}
