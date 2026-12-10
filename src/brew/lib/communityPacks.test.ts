import { describe, expect, it } from "vitest";
import {
  GRINDER_PACK,
  RECIPE_PACK,
  recipeToTechnique,
  validateCommunityGrinder,
  validateCommunityRecipe,
  type CommunityRecipe,
} from "./communityPacks";

const recipe: CommunityRecipe = {
  pack: RECIPE_PACK,
  version: 1,
  id: "jane-v60",
  method: "v60",
  name: "Jane's V60",
  contributor: "jane-doe",
  source: "https://example.com/jane-v60",
  flavor: "Clean",
  mechanic: "Two pours",
  blurb: "A test recipe.",
  doseG: 15,
  brewRatio: 16,
  wantedC: 93,
  timeS: 150,
  grind: "medium",
  steps: [
    { at: "Prep", title: "Rinse", detail: "Rinse the paper, weigh 15 g, grind medium." },
    { at: "0:00", title: "Bloom", detail: "30 g." },
    { at: "2:30", title: "Serve", detail: "Swirl and serve.", kind: "serve" },
  ],
};

const grinder = {
  pack: GRINDER_PACK,
  version: 1,
  id: "acme-mill",
  brand: "Acme",
  name: "Mill",
  kind: "clicks",
  unit: "clicks from zero",
  source: "https://example.com/acme-mill",
  contributor: "jane-doe",
  bands: { v60: { lo: 10, hi: 20 } },
};

describe("community recipe schema", () => {
  it("accepts a complete recipe and turns it into a catalogue technique", () => {
    expect(validateCommunityRecipe(recipe)).toEqual([]);
    const t = recipeToTechnique(recipe);
    expect(t).toMatchObject({ id: "jane-v60", community: true, contributor: "jane-doe", doseG: 15, brewRatio: 16 });
    expect(t.origin).toContain("jane-doe");
  });

  it("requires a https source link and a contributor", () => {
    expect(validateCommunityRecipe({ ...recipe, source: undefined })).toContain("source: an https:// link is required");
    expect(validateCommunityRecipe({ ...recipe, source: "http://example.com" }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, source: "javascript:alert(1)" }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, contributor: "" }).length).toBeGreaterThan(0);
  });

  it("rejects bad ids, methods, numbers, steps and unknown fields", () => {
    expect(validateCommunityRecipe({ ...recipe, id: "Jane V60" }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, method: "kettle" }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, doseG: -1 }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, grind: "powder" }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, steps: [] }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, steps: [{ at: "0:00" }] }).length).toBeGreaterThan(0);
    expect(validateCommunityRecipe({ ...recipe, steps: recipe.steps.slice(1) })[0]).toContain("Prep");
    expect(validateCommunityRecipe({ ...recipe, steps: recipe.steps.slice(0, 2) })[0]).toContain("serve");
    expect(validateCommunityRecipe({ ...recipe, extra: 1 })).toContain("extra: unknown field");
    expect(validateCommunityRecipe(null)).toEqual(["file must be a JSON object"]);
  });
});

describe("community grinder schema", () => {
  it("accepts a complete grinder", () => {
    expect(validateCommunityGrinder(grinder)).toEqual([]);
  });

  it("requires a source link, known bands and lo < hi", () => {
    expect(validateCommunityGrinder({ ...grinder, source: "" }).length).toBeGreaterThan(0);
    expect(validateCommunityGrinder({ ...grinder, bands: {} }).length).toBeGreaterThan(0);
    expect(validateCommunityGrinder({ ...grinder, bands: { v60: { lo: 20, hi: 10 } } }).length).toBeGreaterThan(0);
    expect(validateCommunityGrinder({ ...grinder, bands: { latte: { lo: 1, hi: 2 } } }).length).toBeGreaterThan(0);
    expect(validateCommunityGrinder({ ...grinder, kind: "magic" }).length).toBeGreaterThan(0);
  });
});
