import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";
import { es } from "../../i18n/es";
import { firstMentions, GLOSSARY, splitGlossary } from "./glossary";

describe("glossary", () => {
  it("has a one-line explanation in both languages for every term", () => {
    for (const g of GLOSSARY) {
      const key = `glossary.${g.id}` as keyof typeof en;
      expect(en[key], g.id).toBeTruthy();
      expect(es[key as keyof typeof es], g.id).toBeTruthy();
      expect(en[key]).not.toMatch(/\n/);
    }
  });

  it("marks only the first mention of a term across a recipe", () => {
    const texts = ["Add the coffee, shake the bed flat and tare the scale.", "Pour 30 g for the bloom until the bed is wet.", "Bloom again."];
    const marks = firstMentions(texts, "en");
    expect([...marks[0]].sort()).toEqual(["bed", "tare"]);
    expect([...marks[1]]).toEqual(["bloom"]);
    expect(marks[2].size).toBe(0);
    const parts = splitGlossary(texts[0], "en", marks[0]);
    expect(parts).toEqual(["Add the coffee, shake the ", { id: "bed", text: "bed" }, " flat and ", { id: "tare", text: "tare" }, " the scale."]);
  });

  it("finds the Spanish words, accents included", () => {
    const parts = splitGlossary("Diluye con agua de dilución y revuelve la cama.", "es", new Set(["bypass", "bed"]));
    expect(parts.filter((p) => typeof p !== "string").map((p) => (p as { text: string }).text)).toEqual(["agua de dilución", "cama"]);
  });
});
