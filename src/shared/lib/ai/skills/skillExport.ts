import type { Locale } from "../../../../i18n/translate";
import { CONTRACT_TEXT, composeSystem, guardrailsText } from "./contract";
import type { CoachSkill } from "./types";

/** A skill with its resolved texts, ready to export. */
export interface ExportableSkill {
  skill: CoachSkill;
  title: string;
  description: string;
  /** Who the coach is for this skill's area. */
  base: string;
}

/** Plain text for ChatGPT / Gemini custom instructions: the same system prompt Kaffe sends. */
export function skillPlainText(e: ExportableSkill, locale: Locale): string {
  return composeSystem({ base: e.base, locale, skills: [e.skill] });
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Claude skill name rules: lowercase letters, digits and hyphens. */
export const skillFileName = (id: string) => `kaffe-${id}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

function section(e: ExportableSkill, locale: Locale, level: "#" | "##"): string {
  const sub = level === "#" ? "##" : "###";
  const parts = [
    `${level} ${e.title}`,
    "",
    e.base,
    "",
    `${sub} Rules`,
    "",
    guardrailsText(locale),
    "",
    `${sub} Reply format`,
    "",
    CONTRACT_TEXT,
    "",
    `${sub} Skill`,
    "",
    e.skill.instructions(locale),
  ];
  if (e.skill.example) parts.push("", `${sub} Example`, "", "````markdown", e.skill.example, "````");
  return parts.join("\n");
}

/** A Claude skill file: YAML frontmatter (name, description), then the contract, guardrails and examples. */
export function skillMarkdown(e: ExportableSkill, locale: Locale): string {
  const description = JSON.stringify(oneLine(e.description));
  return [`---`, `name: ${skillFileName(e.skill.id)}`, `description: ${description}`, `---`, "", section(e, locale, "#"), ""].join("\n");
}

/** Every skill in one document (no frontmatter: it is a reference, not a single skill). */
export function allSkillsMarkdown(list: ExportableSkill[], locale: Locale): string {
  return ["# Kaffe coach skills", "", ...list.flatMap((e) => [section(e, locale, "##"), ""])].join("\n");
}
