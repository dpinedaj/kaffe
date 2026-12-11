import { extractBlocks } from "../../../shared/lib/ai/skills/blocks";
import type { RoastIntent } from "../generate";
import { intentFromFields } from "./profileProposal";

export interface RoastCheck {
  diagnosis: string;
  why: string;
  field: string;
  from?: string | number;
  to: unknown;
  /** The change maps to a Generate field; opening it applies the clamped value. */
  intent: Partial<RoastIntent> | null;
}

const MAX_CHECKS = 3;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Valid kaffe-check blocks. A change on a RoastIntent field also carries the clamped patch for "Open in Generate". */
export function parseRoastChecks(raw: string): RoastCheck[] {
  const out: RoastCheck[] = [];
  for (const b of extractBlocks(raw, "kaffe-check")) {
    const change = b.change as { field?: unknown; from?: unknown; to?: unknown } | undefined;
    const diagnosis = text(b.diagnosis, 300);
    const field = text(change?.field, 30);
    if (!diagnosis || !change || typeof change !== "object" || !field || change.to === undefined) continue;
    const from = typeof change.from === "string" || (typeof change.from === "number" && Number.isFinite(change.from)) ? change.from : undefined;
    const patch = intentFromFields({ [field]: change.to });
    out.push({ diagnosis, why: text(b.why, 400), field, from, to: change.to, intent: patch?.intent ?? null });
    if (out.length >= MAX_CHECKS) break;
  }
  return out;
}
