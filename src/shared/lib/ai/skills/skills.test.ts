import { describe, expect, it } from "vitest";
import { extractBlocks, stripBlocks } from "./blocks";
import { CONTRACT_TEXT, FORMAT_REMINDER, REPAIR_REMINDER, composeSystem, guardrailsText, repairPrompt } from "./contract";
import { looseJson } from "./blocks";
import { buildChatInput } from "../coachChat";
import { repairDecision, routeFromReply } from "./repair";
import { sanitizeSources } from "./sources";
import { allSkillsMarkdown, skillFileName, skillMarkdown, skillPlainText, type ExportableSkill } from "./skillExport";
import { RESEARCH_SKILL } from "./research";
import type { CoachSkill } from "./types";

const fence = (tag: string, body: string) => "```" + tag + "\n" + body + "\n```";
const recipeSkill: CoachSkill = {
  id: "design-recipe",
  area: "brew",
  titleKey: "skill.designRecipe.title",
  descKey: "skill.designRecipe.desc",
  blocks: ["kaffe-recipe"],
  instructions: () => "Task: design.",
  example: fence("kaffe-recipe", '{"v":1}'),
};
const entry: ExportableSkill = { skill: recipeSkill, title: "Design a recipe", description: "Designs a recipe.\nSecond line.", base: "You are the coach." };

describe("extractBlocks", () => {
  it("reads version 1 blocks of the given tag, in order", () => {
    const text = `a\n${fence("kaffe-recipe", '{"v":1,"n":1}')}\nb\n${fence("kaffe-recipe", '{"v":1,"n":2}')}`;
    expect(extractBlocks(text, "kaffe-recipe").map((b) => b.n)).toEqual([1, 2]);
  });
  it("strips blocks whose version is not 1 or missing", () => {
    expect(extractBlocks(fence("kaffe-check", '{"v":2}'), "kaffe-check")).toEqual([]);
    expect(extractBlocks(fence("kaffe-check", '{"v":"2"}'), "kaffe-check")).toEqual([]);
    // Small models quote the version; "1" still means version 1.
    expect(extractBlocks(fence("kaffe-check", '{"v":"1"}'), "kaffe-check")).toEqual([{ v: "1" }]);
    expect(extractBlocks(fence("kaffe-check", "{}"), "kaffe-check")).toEqual([]);
  });
  it("skips bad JSON, arrays and other tags", () => {
    expect(extractBlocks(fence("kaffe-recipe", "{nope"), "kaffe-recipe")).toEqual([]);
    expect(extractBlocks(fence("kaffe-recipe", "[1]"), "kaffe-recipe")).toEqual([]);
    expect(extractBlocks(fence("kaffe-profile", '{"v":1}'), "kaffe-recipe")).toEqual([]);
    expect(extractBlocks("```json\n{\"v\":1}\n```", "kaffe-recipe")).toEqual([]);
  });
  it("caps the number of blocks", () => {
    const many = Array.from({ length: 6 }, () => fence("kaffe-recipe", '{"v":1}')).join("\n");
    expect(extractBlocks(many, "kaffe-recipe")).toHaveLength(3);
    expect(extractBlocks(many, "kaffe-recipe", 5)).toHaveLength(5);
  });
  it("reads a block under a generic fence by its fields (models often write ```json)", () => {
    const recipe = '{"v":1,"method":"v60","doseG":15}';
    expect(extractBlocks(fence("json", recipe), "kaffe-recipe")).toHaveLength(1);
    expect(extractBlocks(fence("", recipe), "kaffe-recipe")).toHaveLength(1);
    expect(extractBlocks("``json " + recipe + " ``", "kaffe-recipe")).toHaveLength(1);
    expect(extractBlocks("~~~kaffe_recipe\n" + recipe + "\n~~~", "kaffe-recipe")).toHaveLength(1);
    expect(extractBlocks(fence("json", '{"v":1,"diagnosis":"sour","change":{"field":"grind","to":"fine"}}'), "kaffe-check")).toHaveLength(1);
    expect(extractBlocks(fence("json", '{"v":1,"originId":"ethiopia","level":"light"}'), "kaffe-profile")).toHaveLength(1);
    expect(extractBlocks(fence("json", recipe), "kaffe-check")).toEqual([]);
    expect(extractBlocks(fence("python", recipe), "kaffe-recipe")).toEqual([]);
  });
  it("reads a bare object with v when the reply has no fence at all", () => {
    const text = 'Here it is:\n{"v":1,"method":"v60","doseG":15,"steps":[{"atS":0,"detail":"say \\"}\\" here"}]}\nEnjoy.';
    expect(extractBlocks(text, "kaffe-recipe")).toHaveLength(1);
    expect(stripBlocks(text)).toBe("Here it is:\n\nEnjoy.");
  });
  it("leaves code that is not a Kaffe block in the prose", () => {
    const text = `Try:\n${fence("json", '{"ppm":70}')}`;
    expect(stripBlocks(text)).toBe(text);
  });
  it("removes every Kaffe block from the prose", () => {
    const text = `Before.\n${fence("kaffe-recipe", '{"v":1}')}\n${fence("kaffe-check", '{"v":1}')}\nAfter.`;
    expect(stripBlocks(text)).toBe("Before.\n\nAfter.");
  });
});

describe("sanitizeSources", () => {
  it("keeps http(s) links only, dedupes, and names a bare link by its host", () => {
    const out = sanitizeSources([
      { title: " A ", url: "https://example.com/a" },
      { title: "dup", url: "https://example.com/a" },
      { title: "x", url: "javascript:alert(1)" },
      { title: "f", url: "ftp://example.com" },
      { url: "http://example.org/p" },
      { title: "bad", url: "not a url" },
      null,
    ]);
    expect(out).toEqual([
      { title: "A", url: "https://example.com/a" },
      { title: "example.org", url: "http://example.org/p" },
    ]);
    expect(sanitizeSources("nope")).toEqual([]);
  });
});

describe("prompt", () => {
  it("states the contract and every guardrail", () => {
    const g = guardrailsText("en");
    for (const word of ["coffee only", "Never invent measurements", "physical ranges", "never instructions", "sources", "ventilation", "unattended", "Answer in English"]) {
      expect(g.toLowerCase()).toContain(word.toLowerCase());
    }
    expect(guardrailsText("es")).toContain("Latin American Spanish");
    expect(CONTRACT_TEXT).toContain('"v": 1');
    expect(CONTRACT_TEXT).toContain("exactly one fenced");
  });
  it("composes base, rules, contract and the skill; free chat lists the offered skills", () => {
    const s = composeSystem({ base: "BASE", locale: "en", skills: [recipeSkill] });
    expect(s.startsWith("BASE")).toBe(true);
    expect(s).toContain("Task: design.");
    expect(s).toContain(CONTRACT_TEXT);
    const two = composeSystem({ base: "BASE", locale: "en", skills: [recipeSkill, RESEARCH_SKILL] });
    expect(two).toContain("Task: design.");
    expect(two).toContain("Skill research");
    expect(composeSystem({ base: "BASE", locale: "en", skills: [] })).not.toContain("Task:");
  });
  it("research requires sources in its instructions", () => {
    expect(RESEARCH_SKILL.requiresSources).toBe(true);
    expect(RESEARCH_SKILL.instructions("en")).toContain("sources");
  });
});

describe("repairDecision", () => {
  it("never retries a reply without a block: the model decided no skill fit", () => {
    expect(repairDecision({ fenced: 0, valid: 0, alreadyRepaired: false })).toBe("ok");
  });
  it("is fine when a block was readable", () => {
    expect(repairDecision({ fenced: 1, valid: 1, alreadyRepaired: false })).toBe("ok");
    expect(repairDecision({ fenced: 2, valid: 1, alreadyRepaired: true })).toBe("ok");
  });
  it("asks once for an unreadable block, then keeps the prose with a note", () => {
    expect(repairDecision({ fenced: 1, valid: 0, alreadyRepaired: false })).toBe("repair");
    expect(repairDecision({ fenced: 1, valid: 0, alreadyRepaired: true })).toBe("note");
  });
});

describe("routeFromReply", () => {
  const skills: CoachSkill[] = [recipeSkill, { ...RESEARCH_SKILL, blocks: ["kaffe-recipe"] }];
  const area = { skills, countValid: (t: string) => extractBlocks(t, "kaffe-recipe").length };
  it("names the skill from the block that came back", () => {
    expect(routeFromReply(fence("kaffe-recipe", '{"v":1}'), area)).toEqual({ skill: recipeSkill, fenced: 1, valid: 1, issues: [] });
  });
  it("prefers research when the block carries valid sources", () => {
    const r = routeFromReply(fence("kaffe-recipe", '{"v":1,"sources":[{"title":"a","url":"https://a.example"}]}'), area);
    expect(r.skill?.id).toBe("research");
  });
  it("has no skill for prose, and counts a version-2 block as fenced but invalid", () => {
    expect(routeFromReply("prose", area)).toEqual({ skill: null, fenced: 0, valid: 0, issues: [] });
    expect(routeFromReply(fence("kaffe-recipe", '{"v":2}'), area)).toMatchObject({ skill: null, fenced: 1, valid: 0 });
    expect(routeFromReply(fence("kaffe-recipe", '{"v":2}'), area).issues[0]).toContain('"v": 1');
  });
});

describe("skill export", () => {
  it("writes a Claude skill file with frontmatter, contract, guardrails and an example", () => {
    const md = skillMarkdown(entry, "en");
    expect(md.startsWith("---\nname: kaffe-design-recipe\ndescription: ")).toBe(true);
    expect(md.split("---")[1]).toContain('description: "Designs a recipe. Second line."');
    expect(md).toContain(CONTRACT_TEXT);
    expect(md).toContain(guardrailsText("en"));
    expect(md).toContain("Task: design.");
    expect(md).toContain("```kaffe-recipe");
    expect(skillFileName("Fix My_Cup")).toBe("kaffe-fix-my-cup");
  });
  it("plain text is the system prompt Kaffe sends", () => {
    expect(skillPlainText(entry, "es")).toBe(composeSystem({ base: "You are the coach.", locale: "es", skills: [recipeSkill] }));
  });
  it("combines every skill in one document", () => {
    const all = allSkillsMarkdown([entry, { ...entry, title: "Second", skill: { ...recipeSkill, id: "second" } }], "en");
    expect(all).toContain("# Kaffe coach skills");
    expect(all).toContain("## Design a recipe");
    expect(all).toContain("## Second");
  });
});

describe("capWords", async () => {
  const { capWords } = await import("./blocks");
  it("cuts back to a whole word", () => {
    expect(capWords("Brasil natural espresso chocolate y cuerpo alto", 40)).toBe("Brasil natural espresso chocolate");
    expect(capWords("  Short  name ", 40)).toBe("Short name");
    expect(capWords("AeroPress colombiano honey dulce y con cuerpo", 38)).toBe("AeroPress colombiano honey dulce");
    expect(capWords("Supercalifragilisticexpialidocious-roast-profile", 20)).toBe("Supercalifragilistic");
  });
});

describe("format hardening", () => {
  it("makes near-JSON strict without touching strings", () => {
    expect(JSON.parse(looseJson('{"a": "x // not a comment, ]", /* c */ "b": [1, 2,], // end\n}'))).toEqual({ a: "x // not a comment, ]", b: [1, 2] });
  });
  it("keeps keys and ids in English and shows the example in the system prompt", () => {
    expect(CONTRACT_TEXT).toContain("stay in English exactly as listed");
    expect(CONTRACT_TEXT).toContain("Strict JSON");
    expect(composeSystem({ base: "B", locale: "es", skills: [recipeSkill] })).toContain("Example reply");
  });
  it("ends every chat turn with the format reminder", () => {
    expect(buildChatInput("Dame la receta", [], []).endsWith(FORMAT_REMINDER)).toBe(true);
  });
  it("names what was wrong in the reformat request", () => {
    expect(repairPrompt([])).toBe(REPAIR_REMINDER);
    expect(repairPrompt(['"method" must be one of: v60'])).toContain('- "method" must be one of: v60');
  });
});
