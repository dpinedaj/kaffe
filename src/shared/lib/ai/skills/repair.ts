import { BLOCK_TAGS, type CoachSkill } from "./types";
import { blockIssues, countBlockFences, extractBlocks, hasBlockFence } from "./blocks";
import { sanitizeSources } from "./sources";

export type RepairDecision = "ok" | "repair" | "note";

/**
 * Pure decision after a reply. Only a reply that carries a fenced kaffe-* block which could not be read (wrong `v`,
 * bad JSON, research without sources) is worth one reformat request; if the second reply fails too, the prose is kept
 * with a "no action" note. A reply without any block is never retried: the model decided no skill fit.
 */
export function repairDecision(args: { fenced: number; valid: number; alreadyRepaired: boolean }): RepairDecision {
  if (args.fenced === 0 || args.valid > 0) return "ok";
  return args.alreadyRepaired ? "note" : "repair";
}

export interface ReplyRoute {
  /** The skill the reply used, read from its block; null for plain answers. */
  skill: CoachSkill | null;
  /** Fenced kaffe-* blocks in the reply, readable or not. */
  fenced: number;
  /** Blocks that parsed and validated. */
  valid: number;
  /** When no block was accepted: what was wrong, in English, for the reformat request. */
  issues: string[];
}

/**
 * Which skill a reply used, from the block that came back, among the skills the chat offered. A recipe or profile with
 * valid sources is research. With `requireSources` (the send searched the web) a recipe or profile without valid
 * sources does not count as valid, so it goes through repair and then the "no action" note.
 */
export function routeFromReply(
  text: string,
  area: {
    skills: CoachSkill[];
    countValid(text: string, opts?: { requireSources?: boolean }): number;
    explain?(text: string, opts?: { requireSources?: boolean }): string[];
    requireSources?: boolean;
  },
): ReplyRoute {
  const tags = BLOCK_TAGS.filter((t) => hasBlockFence(text, t));
  const fenced = tags.reduce((n, t) => n + countBlockFences(text, t), 0);
  const valid = fenced === 0 ? 0 : area.countValid(text, { requireSources: area.requireSources === true });
  let skill: CoachSkill | null = null;
  if (valid > 0) {
    for (const tag of tags) {
      const withSources = extractBlocks(text, tag).some((b) => sanitizeSources(b.sources).length > 0);
      const candidates = area.skills.filter((s) => s.blocks.includes(tag));
      skill = (withSources ? candidates.find((s) => s.requiresSources) : undefined) ?? candidates.find((s) => !s.requiresSources) ?? null;
      if (skill) break;
    }
  }
  const opts = { requireSources: area.requireSources === true };
  const issues = fenced > 0 && valid === 0 ? [...new Set([...blockIssues(text), ...(area.explain?.(text, opts) ?? [])])] : [];
  return { skill, fenced, valid, issues };
}
