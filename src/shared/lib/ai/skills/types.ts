import type { MessageKey } from "../../../../i18n/en";
import type { Locale } from "../../../../i18n/translate";

/** The fenced, versioned blocks a coach reply may carry. Each becomes a card with a validator in its area. */
export const BLOCK_TAGS = ["kaffe-recipe", "kaffe-profile", "kaffe-check"] as const;
export type BlockTag = (typeof BLOCK_TAGS)[number];

export type SkillArea = "brew" | "roast" | "both";

/** One thing the coach can do for the user. Areas register their own; the shell only reads this shape. */
export interface CoachSkill {
  id: string;
  area: SkillArea;
  titleKey: MessageKey;
  descKey: MessageKey;
  /** When to use this skill and how to answer, in English; the answer language comes from the guardrails. */
  instructions(locale: Locale): string;
  /** Which blocks this skill may answer with. Empty: prose only. */
  blocks: BlockTag[];
  /** Web research: a proposal without at least one valid http(s) source is dropped. */
  requiresSources?: boolean;
  /** A literal example of the expected reply, used in the exported skill files. */
  example?: string;
}

/** What an area gives the shared coach UI. */
export interface CoachAreaConfig {
  area: "brew" | "roast";
  /** Who the coach is in this area (one short paragraph). */
  base: string;
  skills: CoachSkill[];
  /** How many blocks in the text parse and validate (bad JSON, wrong version, research without sources do not count). */
  countValid(text: string, opts?: { requireSources?: boolean }): number;
  /** Why the area's blocks in the text were not accepted, in English, for the reformat request (empty: nothing to say). */
  explain?(text: string, opts?: { requireSources?: boolean }): string[];
}

export interface CoachSource {
  title: string;
  url: string;
}

/**
 * Every skill id an area registers. Shared code (backup) cannot import the areas, so it checks stored skill ids against
 * this list; a test keeps it equal to the registered skills.
 */
export const KNOWN_SKILL_IDS = ["design-recipe", "fix-my-cup", "design-roast", "compare-roasts", "research"] as const;
