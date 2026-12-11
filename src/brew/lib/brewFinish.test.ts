import { describe, expect, it } from "vitest";
import { BREW_METHODS, techniquesFor, type BrewStep } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import { buildTimeline, stepSeconds } from "./brewTimer";

const TITLE = { en: "Finish", es: "Terminar" } as const;
const OLD_ENDINGS = { en: ["finish", "lift", "serve"], es: ["terminar", "levantar", "servir", "final"] } as const;

/** Every method x technique (built-in and community) x Everyday/Tuned x language x roast. */
function allRecipes() {
  const out: { id: string; locale: "en" | "es"; timeS: number; steps: BrewStep[] }[] = [];
  for (const m of BREW_METHODS) {
    for (const technique of [undefined, ...techniquesFor(m.id).map((t) => t.id)]) {
      for (const techniqueMode of ["everyday", "tuned"] as const) {
        for (const locale of ["en", "es"] as const) {
          for (const [roastStyle, daysSinceRoast] of [["light", 4], ["dark", 20]] as const) {
            const card = recommendBrew({ method: m.id, roastStyle, drinkPlan: "rest", daysSinceRoast, technique, techniqueMode, locale });
            out.push({ id: `${m.id}/${technique ?? "default"}/${techniqueMode}/${locale}/${roastStyle}`, locale, timeS: card.timeS, steps: card.steps });
          }
        }
      }
    }
  }
  return out;
}

describe("one standard ending for every recipe", () => {
  const recipes = allRecipes();

  it("ends with exactly one Finish step, last, with no other lift / serve / finish card", () => {
    for (const { id, locale, steps } of recipes) {
      const finals = steps.filter((s) => s.title === TITLE[locale]);
      expect(finals.length, id).toBe(1);
      expect(steps[steps.length - 1].title, id).toBe(TITLE[locale]);
      for (const s of steps.slice(0, -1)) expect(OLD_ENDINGS[locale], `${id} · ${s.title}`).not.toContain(s.title.trim().toLowerCase());
    }
  });

  it("puts the Finish at the end of the brew: after every other timed step and not past the timeline", () => {
    for (const { id, steps, timeS } of recipes) {
      const fin = stepSeconds(steps[steps.length - 1].at);
      expect(fin, `${id} has a clock time`).not.toBeNull();
      for (const s of steps.slice(0, -1)) {
        const t = stepSeconds(s.at);
        if (t != null) expect(t, `${id} · ${s.at} ${s.title}`).toBeLessThanOrEqual(fin!);
      }
      expect(fin!, id).toBeLessThanOrEqual(buildTimeline(steps, timeS).totalS);
    }
  });

  it("keeps every visible title to 24 characters", () => {
    for (const { id, steps } of recipes) for (const s of steps) expect(s.title.length, `${id}: ${s.title}`).toBeLessThanOrEqual(24);
  });

  it("keeps the visible Finish short and the long text in its note", () => {
    for (const { id, steps } of recipes) {
      const fin = steps[steps.length - 1];
      expect(fin.title.length, id).toBeLessThanOrEqual(24);
      expect(fin.detail.length, `${id}: ${fin.detail}`).toBeLessThanOrEqual(90);
      expect(fin.kind, id).toBeDefined();
    }
  });

  it("keeps the lift time of the recipes that already had one", () => {
    const at = (method: "v60" | "switch" | "siphon" | "espresso", technique: string) => {
      const steps = recommendBrew({ method, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 4, technique }).steps;
      return steps[steps.length - 1];
    };
    expect(at("v60", "kasuya-acid")).toMatchObject({ at: "3:30", kind: "remove", title: "Finish", detail: "Lift the dripper and serve" });
    expect(at("v60", "kasuya-acid").note).toContain("go bitter");
    expect(at("switch", "fukahori")).toMatchObject({ at: "2:20", kind: "remove" });
    expect(at("siphon", "sprudge").at).toBe("3:30");
    expect(at("espresso", "stock")).toMatchObject({ at: "0:27" });
  });
});
