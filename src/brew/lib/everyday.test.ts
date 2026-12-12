import { describe, expect, it } from "vitest";
import { BASE, BREW_METHODS, recipeOrigin, techniquesFor, type BrewMethod, type BrewStep } from "./brewCatalogue";
import { stepSeconds } from "./brewTimer";
import { everydayTechniqueId, recommendBrew, suggestedTechniqueId } from "./brewRecommend";
import { everydaySkips, stepFacts, techniqueDifficulty } from "./techniqueDifficulty";
import type { FlavorId, ProcessId, RoastStyleId } from "../../shared/lib/knowledge";

const STYLES: RoastStyleId[] = ["light", "medium", "dark"];
const FLAVOR_SETS: FlavorId[][] = [[], ["juicy"], ["floral"], ["body"], ["lightSweet"], ["clean"]];
const PROCESSES: ProcessId[] = ["washed", "natural"];

function coffees() {
  const out: { style: RoastStyleId; flavors: FlavorId[]; process: ProcessId; days: number }[] = [];
  for (const style of STYLES)
    for (const flavors of FLAVOR_SETS)
      for (const process of PROCESSES)
        for (const days of [3, 20]) out.push({ style, flavors, process, days });
  return out;
}

describe("everyday technique", () => {
  it("every method with techniques has exactly one everyday technique", () => {
    for (const m of BREW_METHODS) {
      const techs = techniquesFor(m.id);
      if (techs.length === 0) continue;
      expect(techs.filter((x) => x.everyday), m.id).toHaveLength(1);
      expect(everydayTechniqueId(m.id), m.id).toBe(techs.find((x) => x.everyday)!.id);
    }
  });

  it("suggestedTechniqueId: tuned is the default, everyday is the daily technique", () => {
    for (const m of BREW_METHODS) {
      for (const c of coffees()) {
        const tuned = suggestedTechniqueId(m.id, c.style, c.flavors, c.process, c.days < 7);
        expect(suggestedTechniqueId(m.id, c.style, c.flavors, c.process, c.days < 7, "tuned")).toBe(tuned);
        expect(suggestedTechniqueId(m.id, c.style, c.flavors, c.process, c.days < 7, "everyday")).toBe(
          everydayTechniqueId(m.id),
        );
      }
    }
  });

  it("tuned mode is unchanged by the new option", () => {
    for (const m of BREW_METHODS) {
      for (const c of coffees()) {
        const q = { method: m.id, roastStyle: c.style, drinkPlan: "rest" as const, daysSinceRoast: c.days, flavors: c.flavors, process: c.process };
        const a = recommendBrew(q);
        const b = recommendBrew({ ...q, techniqueMode: "tuned" });
        expect(b).toEqual(a);
        expect(a.everyday).toBeUndefined();
      }
    }
  });

  it("keeps the coffee's own dose, ratio, temperature and grind", () => {
    for (const m of BREW_METHODS) {
      if (techniquesFor(m.id).length === 0) continue;
      for (const c of coffees()) {
        const q = { method: m.id, roastStyle: c.style, drinkPlan: "rest" as const, daysSinceRoast: c.days, flavors: c.flavors, process: c.process };
        const day = recommendBrew({ ...q, techniqueMode: "everyday" });
        const where = `${m.id} ${JSON.stringify(c)}`;
        expect(day.everyday, where).toBe(true);
        expect(day.technique, where).toBe(everydayTechniqueId(m.id));
        expect(day.cardDoseG, where).toBe(BASE[m.id][c.style].doseG);
        const tuned = recommendBrew(q);
        const tunedTech = techniquesFor(m.id).find((x) => x.id === tuned.technique)!;
        const overrides =
          tunedTech.doseG != null || tunedTech.brewRatio != null || tunedTech.grind != null || tunedTech.wantedC != null || tunedTech.lockTemp;
        expect(day.tunedTechnique, where).toBe(tuned.technique);
        if (overrides) continue;
        expect(day.coffeeG, where).toBe(tuned.coffeeG);
        expect(day.ratioN, where).toBe(tuned.ratioN);
        expect(day.grind, where).toBe(tuned.grind);
        expect(day.wantedC, where).toBe(tuned.wantedC);
        expect(day.kettleC, where).toBe(tuned.kettleC);
      }
    }
  });

  it("drops a technique's own temperature profile and uses the single recommended temperature", () => {
    // Tuned Peng (96 / 80 °C split) vs everyday on the same light, floral coffee.
    const q = { method: "v60" as const, roastStyle: "light" as const, drinkPlan: "rest" as const, daysSinceRoast: 20, flavors: ["floral" as FlavorId] };
    const tuned = recommendBrew(q);
    expect(tuned.technique).toBe("peng");
    const day = recommendBrew({ ...q, techniqueMode: "everyday" });
    expect(day.kettleNote).not.toMatch(/80/);
    expect(day.ratioN).toBe(recommendBrew({ ...q, technique: "hoffmann" }).ratioN);
  });

  it("an explicit technique wins over the mode", () => {
    const q = { method: "v60" as const, roastStyle: "light" as const, drinkPlan: "rest" as const, daysSinceRoast: 20 };
    expect(recommendBrew({ ...q, technique: "winton", techniqueMode: "everyday" }).technique).toBe("winton");
  });

  it("everyday steps are never advanced", () => {
    for (const m of BREW_METHODS) {
      if (techniquesFor(m.id).length === 0) continue;
      const q = { method: m.id, roastStyle: "light" as const, drinkPlan: "rest" as const, daysSinceRoast: 20 };
      const day = recommendBrew({ ...q, techniqueMode: "everyday" });
      expect(techniqueDifficulty(day.steps), m.id).not.toBe("advanced");
    }
  });
});

const POUR_OVER: BrewMethod[] = ["v60", "kalita", "origami", "chemex", "orea", "switch", "clever", "batch"];
const COMPETITION = /WBrC|WAC|WBC|World|Championship|Brewers Cup|Barista/i;

describe("everyday = standard routines", () => {
  it("every everyday technique has a source label that is not a competition", () => {
    for (const m of BREW_METHODS) {
      const id = everydayTechniqueId(m.id);
      if (!id) continue;
      const origin = recipeOrigin(m.id, id);
      expect(origin, m.id).toBeTruthy();
      expect(origin, `${m.id}/${id}: ${origin}`).not.toMatch(COMPETITION);
    }
  });

  it("no pour-over everyday routine stirs with a spoon", () => {
    for (const method of POUR_OVER) {
      for (const style of STYLES) {
        for (const days of [3, 20]) {
          const day = recommendBrew({ method, roastStyle: style, drinkPlan: "rest", daysSinceRoast: days, techniqueMode: "everyday" });
          for (const st of day.steps) {
            expect(st.kind, `${method} ${style} ${st.title}`).not.toBe("stir");
            // Batch stirs the carafe (not a spoon in the bed), so its circular stir is fine.
            if (method === "batch") continue;
            expect(st.motion?.startsWith("stir") ?? false, `${method} ${style} ${st.title}`).toBe(false);
          }
        }
      }
    }
  });

  it("pour amounts rise to exactly the total water", () => {
    for (const method of ["v60", "kalita", "origami", "chemex", "orea", "switch", "clever"] as const) {
      for (const c of coffees()) {
        const day = recommendBrew({ method, roastStyle: c.style, drinkPlan: "rest", daysSinceRoast: c.days, flavors: c.flavors, process: c.process, techniqueMode: "everyday" });
        const pours = day.steps.filter((x) => x.toG != null);
        expect(pours.length, method).toBeGreaterThanOrEqual(method === "clever" ? 1 : 2);
        let prev = 0;
        for (const p of pours) {
          expect(p.fromG, `${method} ${p.title}`).toBe(prev);
          expect(p.toG!, `${method} ${p.title}`).toBeGreaterThan(prev);
          prev = p.toG!;
        }
        expect(prev, method).toBe(day.waterG);
        expect(pours.filter((x) => x.kind === "pour").length, method).toBeLessThanOrEqual(3);
      }
    }
  });

  it("V60 everyday is Hario's structure on the coffee's own numbers", () => {
    // Dark: the tuned pick (Hoffmann) carries no numbers of its own, so everyday and tuned share every value.
    const q = { method: "v60" as const, roastStyle: "dark" as const, drinkPlan: "rest" as const, daysSinceRoast: 20 };
    const day = recommendBrew({ ...q, techniqueMode: "everyday" });
    const tuned = recommendBrew(q);
    expect(day.technique).toBe("standard");
    expect([day.coffeeG, day.ratioN, day.wantedC, day.grind]).toEqual([tuned.coffeeG, tuned.ratioN, tuned.wantedC, tuned.grind]);
    const bloom = day.steps.find((x) => x.kind === "bloom")!;
    expect(bloom.toG).toBe(Math.round(day.coffeeG * 3));
    const pours = day.steps.filter((x) => x.kind === "pour");
    expect(pours).toHaveLength(2);
    expect(pours[0].toG).toBe(Math.round(day.waterG * 0.6));
    expect(pours[1].toG).toBe(day.waterG);
  });

  it("AeroPress everyday follows the Signature Brew: stir within 15 s, press 60+ s after the stir", () => {
    const day = recommendBrew({ method: "aeropress", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, techniqueMode: "everyday" });
    expect(day.technique).toBe("standard");
    // Dark roasts use more water, so the stir waits for the pour (water / 8 g/s); light stays inside 15 s.
    expect(recipeOrigin("aeropress", "standard")).toBe("AeroPress · Signature Brew");
    const stir = day.steps.find((x) => x.kind === "stir")!;
    const press = day.steps.find((x) => x.kind === "press")!;
    expect(stepSeconds(stir.at)!).toBeLessThanOrEqual(15);
    expect(stepSeconds(press.at)! - stepSeconds(stir.at)!).toBeGreaterThanOrEqual(60);
    expect(recipeOrigin("aeropress", "classic")).toBe("Kaffe heuristic · standard upright");
  });

  it("Switch everyday keeps the valve closed until 2:00 and has no stir", () => {
    const day = recommendBrew({ method: "switch", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, techniqueMode: "everyday" });
    expect(day.technique).toBe("standard");
    expect(day.steps.filter((x) => x.kind === "open").map((x) => x.at)).toEqual(["2:00"]);
    expect(day.steps.some((x) => x.kind === "close")).toBe(false);
  });
});

const step = (kind: BrewStep["kind"], detail = "", at = "0:00"): BrewStep => ({ at, title: "x", detail, kind });
const prep = (temp = "92 °C"): BrewStep => ({ at: "Prep", title: "Prep", detail: `Heat water to ${temp}.` });

describe("techniqueDifficulty", () => {
  it("bloom + two pours is easy", () => {
    expect(techniqueDifficulty([prep(), step("bloom"), step("pour"), step("pour")])).toBe("easy");
  });
  it("many pours, stirs and a valve move it to medium", () => {
    const steps = [prep(), step("bloom"), step("pour"), step("pour"), step("pour"), step("stir"), step("open")];
    expect(techniqueDifficulty(steps)).toBe("medium");
  });
  it("a second temperature, a bypass and valve work make it advanced", () => {
    const steps = [prep(), step("pour", "92 °C"), step("close"), step("open"), step("pour", "80 °C"), step("press"), step("pour")];
    const f = stepFacts(steps);
    expect(f.tempChange).toBe(true);
    expect(f.bypass).toBe(true);
    expect(techniqueDifficulty(steps)).toBe("advanced");
  });
  it("a pour after the press is a bypass, not a pour", () => {
    expect(stepFacts([prep(), step("pour"), step("press"), step("pour")])).toMatchObject({ pours: 1, bypass: true });
  });
  it("lists what everyday skips", () => {
    const tuned = [prep("96 °C"), step("pour", "96 °C"), step("swirl"), step("pour", "80 °C")];
    const day = [prep("96 °C"), step("pour", "96 °C"), step("pour", "96 °C")];
    expect(everydaySkips(tuned, day)).toEqual(["temperature", "agitation"]);
    expect(everydaySkips(day, day)).toEqual([]);
  });
});
