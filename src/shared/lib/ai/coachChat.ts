import { FORMAT_REMINDER } from "./skills/contract";

export const AGENT_DEFAULT_QUESTION = "Review the context above and suggest what to change.";

export interface ChatAttachmentInput {
  kind?: unknown;
  label?: unknown;
  context?: unknown;
}

/** Chat mode: the attachments (frozen snapshots), the recent turns and the question, as plain text. */
export function buildChatInput(question: string, attachments: unknown, history: unknown): string {
  const list = Array.isArray(attachments) ? (attachments as ChatAttachmentInput[]) : [];
  const parts: string[] = [];
  if (list.length === 0) parts.push("No attachments: answer from general knowledge and say so when a number would need the data.");
  // Only real strings are read: a request body can carry anything, and String() on a crafted object can throw.
  const text = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
  for (const a of list) {
    if (!a || typeof a !== "object") continue;
    parts.push(`Attachment (${text(a.kind, "?")}): ${text(a.label)}`, text(a.context), "");
  }
  parts.push("Recent chat:", JSON.stringify(history ?? []), "", "User question:", question, "", FORMAT_REMINDER);
  return parts.join("\n");
}

/** The whole prompt for an outside agent in chat mode (system prompt + attachments + recent turns). */
export function buildAgentChatPrompt(args: { system: string; question?: string; attachments: unknown; history?: unknown }): string {
  return [
    args.system,
    "",
    "---",
    "",
    buildChatInput(args.question?.trim() || AGENT_DEFAULT_QUESTION, args.attachments, args.history ?? []),
  ].join("\n");
}
