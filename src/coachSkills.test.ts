import { describe, expect, it } from "vitest";
import { BREW_AREA } from "./brew/lib/ai/skills";
import { ROAST_AREA } from "./roast/lib/ai/skills";
import { KNOWN_SKILL_IDS } from "./shared/lib/ai/skills/types";

describe("KNOWN_SKILL_IDS", () => {
  it("lists exactly the skills the areas register (backup keeps only these ids)", () => {
    const ids = new Set([...BREW_AREA.skills, ...ROAST_AREA.skills].map((s) => s.id));
    expect([...ids].sort()).toEqual([...KNOWN_SKILL_IDS].sort());
  });
});
