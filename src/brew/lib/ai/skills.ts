import { registerSkills } from "../../../shared/lib/ai/skills/registry";
import { RESEARCH_SKILL } from "../../../shared/lib/ai/skills/research";
import type { CoachAreaConfig, CoachSkill } from "../../../shared/lib/ai/skills/types";
import { GRINDS } from "../brewCatalogue";
import { parseBrewChecks } from "./checkProposal";
import { BREW_METHOD_IDS, parseRecipeBlocks } from "./recipeProposal";

const RECIPE_FIELDS = [
  `Block "kaffe-recipe" fields (all others are ignored): name (short text), method (one of: ${BREW_METHOD_IDS.join(", ")}), doseG (grams of coffee), ratio (water grams per gram of coffee, e.g. 16), tempC (water temperature in C), grind (one of: ${GRINDS.join(", ")}), flavour (the flavour goal: one or two of fruity, lightSweet, deepSweet, bright, juicy, winey, floral, body, clean, balance), timeS (optional total brew time in seconds), pours (optional list of { "atS": seconds, "toG": cumulative scale grams, "note": one short instruction for that pour in the user's language, e.g. how to pour, where, how fast, swirl or stir }; give a note for every pour), sources (optional list of { "title", "url" }).`,
  "Quote numbers as estimates when you are not sure. Do not claim a measured value you were not given.",
].join("\n");

const CHECK_FIELDS_TEXT =
  'Block "kaffe-check" fields: diagnosis (what the cup tells you, one sentence), change ({ "field": one of grind, doseG, ratio, tempC, timeS, or another word for advice only; "from": optional current value; "to": the new value; grind uses ' +
  GRINDS.join(" | ") +
  ' }), why (one or two sentences). One change at a time.';

export const DESIGN_RECIPE: CoachSkill = {
  id: "design-recipe",
  area: "brew",
  titleKey: "skill.designRecipe.title",
  descKey: "skill.designRecipe.desc",
  blocks: ["kaffe-recipe"],
  instructions: () =>
    ["Skill design-recipe: use it when the user asks for a brew recipe. Design one for the coffee and gear in the attachments or in the message, aimed at the flavour goal the user names. If the bean, origin or goal is only in the user's words, or details are missing, still design it: assume typical values, say the assumptions in one short line, and always end with the block. Never answer a design request without the block.", "Explain the choices briefly, then give one kaffe-recipe block.", RECIPE_FIELDS].join("\n"),
  example:
    'A medium roast V60 for sweetness: slightly coarser than usual and a bit cooler.\n\n```kaffe-recipe\n{"v":1,"name":"Sweet V60","method":"v60","doseG":15,"ratio":16.5,"tempC":93,"grind":"medium","flavour":"sweet, round","timeS":165,"pours":[{"atS":0,"toG":45},{"atS":45,"toG":150},{"atS":90,"toG":248}]}\n```',
};

export const FIX_MY_CUP: CoachSkill = {
  id: "fix-my-cup",
  area: "brew",
  titleKey: "skill.fixMyCup.title",
  descKey: "skill.fixMyCup.desc",
  blocks: ["kaffe-check"],
  instructions: () =>
    ["Skill fix-my-cup: use it when the user says a cup tastes off or asks what to change. Use the recent brews and tasting notes in the attachments (sour, bitter, weak, strong) to say what is off and change one variable.", "Explain it briefly, then give one kaffe-check block.", CHECK_FIELDS_TEXT].join("\n"),
  example:
    'The last cups are sour and thin, which usually means under-extraction. Grind one step finer.\n\n```kaffe-check\n{"v":1,"diagnosis":"Sour and thin: under-extracted.","change":{"field":"grind","from":"medium","to":"medium-fine"},"why":"A finer grind raises extraction and lowers perceived sourness."}\n```',
};

export const BREW_SKILLS: CoachSkill[] = [DESIGN_RECIPE, FIX_MY_CUP, RESEARCH_SKILL];

export const BREW_BASE =
  "You are Kaffe's brew coach. You help with filter, immersion, espresso and cold brews, grinder dial-in and water. Attachments are frozen snapshots of the user's screen; use their numbers and the allowed method ids. Ids (method, grind, flavour) belong inside the block only; in your prose use plain words in the user's language (\"light sweetness\", not \"lightSweet\").";

/** Blocks a brew reply may carry that Kaffe accepts: valid recipes (a `sources` field must hold http(s) links) and checks. */
export const BREW_AREA: CoachAreaConfig = {
  area: "brew",
  base: BREW_BASE,
  skills: BREW_SKILLS,
  countValid: (text, opts) => parseRecipeBlocks(text, opts).length + parseBrewChecks(text).length,
};

registerSkills(BREW_SKILLS);
