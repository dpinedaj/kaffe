import { registerSkills } from "../../../shared/lib/ai/skills/registry";
import { RESEARCH_SKILL } from "../../../shared/lib/ai/skills/research";
import type { CoachAreaConfig, CoachSkill } from "../../../shared/lib/ai/skills/types";
import { GRINDS } from "../brewCatalogue";
import { parseBrewChecks } from "./checkProposal";
import { BREW_METHOD_IDS, parseRecipeBlocks, recipeIssues } from "./recipeProposal";

const RECIPE_FIELDS = [
  `Block "kaffe-recipe" fields (all others are ignored): name (short text), method (one of: ${BREW_METHOD_IDS.join(", ")}), doseG (grams of coffee), ratio (water grams per gram of coffee, e.g. 16), bypassG (optional: grams of water added to the brewed coffee at the end, hot or cold; ratio is then the brew ratio through the coffee only), tempC (water temperature in C), grind (one of: ${GRINDS.join(", ")}), flavour (the flavour goal: one or two of fruity, lightSweet, deepSweet, bright, juicy, winey, floral, body, clean, balance), timeS (total brew time in seconds), about (2-4 sentences: the idea of the recipe and why it suits this coffee; for an adapted recipe, what you kept and what you changed and why), credit (who or what it is adapted from, e.g. a champion and the competition and year; omit for your own design), prep (before brewing: rinse, preheat, grind setting, bed prep), water (the water recipe or minerals when it matters, e.g. a named recipe or target ppm), steps (the brew in order), tips (up to 4 short taste-and-adjust tips), sources (list of { "title", "url" }).`,
  'Each step: { "atS": start in seconds, "kind": one of bloom | pour | swirl | stir | wait | press | flip | serve, "toG": cumulative scale grams at the end of a pour or bloom, "endS": when that pour should be finished, "title": a short name, "detail": 1-3 sentences a barista would write, "motion": optional spiral | center | swirl | stir-ns-ew | press | flip | stir-round | break | skim | open | close | remove | decant }.',
  "Write the card like Kaffe's own competition cards: each detail says how to pour (where, how high, how fast in g/s), the agitation (swirl, stir, none), what to watch (bed, drawdown, colour) and why. Every step gets a detail. Give exact numbers in the detail whenever something changes mid-brew (e.g. \"switch the kettle to 80 °C\"); tempC is the starting temperature.",
  "The numbers must agree: the last pour's toG equals doseG × ratio, and timeS is when the drawdown ends. With a bypass, the brew pours end at doseG × ratio and the bypass is its own pour step after the press or drawdown, its toG reading on from there (doseG × ratio + bypassG).",
  "When the batch is bigger than the brewer holds (the user names its size, or e.g. an AeroPress Go holds about 240 ml, a small French press 350 ml), keep the batch: brew a concentrate that fits (ratio as low as 1:5 to 1:8, more dose, finer or longer) and give the rest as bypassG, so the cup lands at a normal strength. Remember the grounds take room and keep about 2 g of water per gram.",
  "Structure: steps in time order, one ending. At most one serve step and it is the last step, at atS = timeS (dilution, decanting and serving belong in it). Taste-and-adjust advice goes in tips, never in a step. Use only kinds and motions that fit the brewer: flip only for AeroPress, press only for AeroPress, French press or phin, the open and close motions only for a Switch or Clever.",
  "When you researched or were given a published or champion recipe, turn that research into the design: keep its structure (temperatures, pour schedule, agitation, ratio) and carry over every useful detail you found (technique, water, the reasoning behind each step). You are free to add those details in about, prep, water, steps and tips; the format and the ranges above still apply, and adaptations for this coffee are explained in about.",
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
    'A medium roast V60 for sweetness: slightly coarser than usual and a bit cooler, with two gentle pours.\n\n```kaffe-recipe\n' +
    JSON.stringify({
      v: 1,
      name: "Sweet V60",
      method: "v60",
      doseG: 15,
      ratio: 16.5,
      tempC: 93,
      grind: "medium",
      flavour: "lightSweet",
      timeS: 180,
      about: "A two-pour V60 that keeps agitation low so a medium roast stays sweet and round instead of drying.",
      prep: "Rinse the paper with hot water and dump it. Grind just before brewing, add the coffee and shake the bed flat.",
      steps: [
        { atS: 0, kind: "bloom", toG: 45, endS: 10, title: "Bloom", detail: "Pour 45 g in a slow spiral from the centre out so every ground is wet, then give one gentle swirl." },
        { atS: 45, kind: "pour", toG: 150, endS: 75, title: "First pour", detail: "Pour to 150 g in slow circles at about 4 g/s, staying off the paper. Let the level drop a little before the next pour.", motion: "spiral" },
        { atS: 90, kind: "pour", toG: 248, endS: 120, title: "Second pour", detail: "Pour to 248 g in the centre at the same pace, then one soft swirl to flatten the bed." },
        { atS: 120, kind: "wait", title: "Drawdown", detail: "Let it drain; a flat bed and a finish around 3:00 mean an even extraction." },
      ],
      tips: ["Sour or thin: grind one step finer.", "Bitter or drying: one step coarser or 1-2 °C cooler."],
    }) +
    "\n```",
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
  explain: (text, opts) => recipeIssues(text, opts),
};

registerSkills(BREW_SKILLS);
