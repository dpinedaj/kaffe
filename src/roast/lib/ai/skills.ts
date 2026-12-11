import { registerSkills } from "../../../shared/lib/ai/skills/registry";
import { RESEARCH_SKILL } from "../../../shared/lib/ai/skills/research";
import type { CoachAreaConfig, CoachSkill } from "../../../shared/lib/ai/skills/types";
import { parseRoastChecks } from "./checkProposal";
import { BASE_CHAT_INSTRUCTIONS, PROFILE_SKILL_INSTRUCTIONS, parseProfileBlocks } from "./profileProposal";

export const DESIGN_ROAST: CoachSkill = {
  id: "design-roast",
  area: "roast",
  titleKey: "skill.designRoast.title",
  descKey: "skill.designRoast.desc",
  blocks: ["kaffe-profile"],
  instructions: () => ["Skill design-roast: use it when the user asks for a roast or profile to try. Design one for the bean and goal in the attachments or in the message. If the bean, origin or goal is only in the user's words, or details are missing, still design it: assume typical values, say the assumptions in one short line, and always end with the block. Never answer a design request without the block.", PROFILE_SKILL_INSTRUCTIONS].join("\n"),
  example:
    'A light roast to keep the florals: finish a little earlier.\n\n```kaffe-profile\n{"v":1,"roastStyle":"light","drinkPlan":"rest","level":1.5,"expectFc":206}\n```',
};

export const COMPARE_ROASTS: CoachSkill = {
  id: "compare-roasts",
  area: "roast",
  titleKey: "skill.compareRoasts.title",
  descKey: "skill.compareRoasts.desc",
  blocks: ["kaffe-check"],
  instructions: () =>
    [
      "Skill compare-roasts: use it when the user asks to compare roasts or what to change. Compare the roasts in the attachments (curves, phases, RoR events) and say what differs and what to change next time. Change one thing.",
      'Then give one kaffe-check block: { "v": 1, "diagnosis": one sentence, "change": { "field": a RoastIntent field such as level, expectFc, roastStyle, drinkPlan or altitudeM, or another word for advice only; "from": optional current value; "to": the new value }, "why": one or two sentences }.',
    ].join("\n"),
  example:
    'The second roast crashed into first crack; the first kept a smooth decline.\n\n```kaffe-check\n{"v":1,"diagnosis":"RoR crashed at first crack in roast 2.","change":{"field":"level","from":1.8,"to":1.6},"why":"A slightly lighter level finishes sooner and keeps heat going into development."}\n```',
};

export const ROAST_SKILLS: CoachSkill[] = [DESIGN_ROAST, COMPARE_ROASTS, RESEARCH_SKILL];

export const ROAST_AREA: CoachAreaConfig = {
  area: "roast",
  base: `${BASE_CHAT_INSTRUCTIONS}\nIds (origin, process, style, flavour) belong inside the block only; in your prose use plain words in the user's language.`,
  skills: ROAST_SKILLS,
  countValid: (text, opts) => parseProfileBlocks(text, opts).length + parseRoastChecks(text).length,
};

registerSkills(ROAST_SKILLS);
