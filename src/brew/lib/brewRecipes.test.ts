import { afterEach, describe, expect, it } from "vitest";
import { techniquesFor } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import {
  USER_RECIPE_KIND,
  USER_RECIPE_PACK,
  blankRecipe,
  cloneFromCard,
  importRecipes,
  moveStep,
  loadMine,
  parseRecipeFile,
  removeMine,
  saveMine,
  serializePack,
  serializeRecipe,
  upsertMine,
  viewUserRecipe,
  youOrigin,
} from "./brewRecipes";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

afterEach(() => {
  saveMine([]);
});

describe("youOrigin", () => {
  it("prints You · ISO date", () => {
    expect(youOrigin(new Date(2026, 8, 23))).toBe("You · 2026-09-23");
  });
});

describe("blank recipe", () => {
  it("starts empty for the current method", () => {
    const rec = blankRecipe("v60");
    expect(rec.method).toBe("v60");
    expect(rec.forkedFrom).toBeUndefined();
    expect(rec.steps).toEqual([{ at: "", title: "", detail: "" }]);
    expect(rec.name).toBe("");
    expect(rec.origin).toMatch(/^You · /);
  });
});

describe("clone and view", () => {
  it("forks a championship card without mutating it", () => {
    const card = recommendBrew({
      method: "v60",
      roastStyle: "light",
      drinkPlan: "rest",
      daysSinceRoast: 14,
      flavors: ["juicy"],
    });
    const mine = cloneFromCard(card, "House V60");
    expect(mine.name).toBe("House V60");
    expect(mine.method).toBe("v60");
    expect(mine.forkedFrom).toMatch(/WBrC 2016/);
    expect(mine.origin).toMatch(/^You · /);
    expect(mine.steps.length).toBe(card.steps.length);
    expect(mine.coffeeG).toBe(card.coffeeG);
    expect(card.origin).toMatch(/WBrC 2016/);
  });

  it("caps a saved kettle target at kitchen boil", () => {
    const card = recommendBrew({
      method: "v60",
      roastStyle: "light",
      drinkPlan: "rest",
      daysSinceRoast: 4,
    });
    const mine = cloneFromCard(card);
    mine.wantedC = 96;
    const view = viewUserRecipe(mine, 1800);
    expect(view.cappedByBoil).toBe(true);
    expect(view.kettleC).toBeLessThan(94);
    expect(view.origin).toMatch(/^You · /);
    expect(view.why.some((line) => /Championship cards were not edited/.test(line))).toBe(true);
  });

  describe("brewer size", () => {
    const aero = () => {
      const m = blankRecipe("aeropress");
      m.coffeeG = 23;
      m.ratioN = 15;
      m.bypassG = undefined;
      m.timeS = 120;
      m.steps = [
        { at: "0:00", title: "Pour 345 g", detail: "Pour to 345 g, stir.", kind: "pour", fromG: 0, toG: 345 },
        { at: "1:30", title: "Press", detail: "Press gently.", kind: "press" },
      ];
      return m;
    };

    it("fits a saved recipe to the brewer and tops up", () => {
      const m = aero();
      const before = JSON.stringify(m);
      const v = viewUserRecipe(m, undefined, "en", 295);
      expect(v.waterG).toBe(257);
      expect(v.bypassG).toBe(345 - 257);
      expect(v.cupG).toBe(345);
      expect(v.capacity?.concentrated).toBe(true);
      expect(v.steps[0].toG).toBe(257);
      expect(v.steps[0].title).toBe("Pour 257 g");
      expect(v.steps[0].detail).toBe("Pour to 257 g, stir.");
      const top = v.steps[v.steps.length - 1];
      expect(top.title).toBe("Top up");
      expect(top.toG).toBe(88);
      expect(v.why.some((l) => l.includes("295"))).toBe(true);
      expect(JSON.stringify(m)).toBe(before);
    });

    it("raises a recipe's own bypass pour instead of adding a step", () => {
      const m = aero();
      m.ratioN = 17;
      m.bypassG = 100;
      m.steps = [
        { at: "0:00", title: "Pour", detail: "Pour to 291 g.", kind: "pour", fromG: 0, toG: 291 },
        { at: "1:30", title: "Press", detail: "Press.", kind: "press" },
        { at: "2:00", title: "Dilute", detail: "Add 100 g.", kind: "pour", fromG: 0, toG: 100 },
      ];
      const v = viewUserRecipe(m, undefined, "en", 295);
      expect(v.waterG).toBe(257);
      expect(v.bypassG).toBe(134);
      expect(v.steps).toHaveLength(3);
      expect(v.steps[0].toG).toBe(257);
      expect(v.steps[0].detail).toBe("Pour to 257 g.");
      expect(v.steps[2].toG).toBe(134);
      expect(v.steps[2].detail).toBe("Add 134 g.");
    });

    it("leaves the recipe alone without a size or for brewers without one", () => {
      const m = aero();
      expect(viewUserRecipe(m).steps).toEqual(m.steps);
      expect(viewUserRecipe(m).capacity).toBeUndefined();
      const v = blankRecipe("v60");
      expect(viewUserRecipe(v, undefined, "en", 295).capacity).toBeUndefined();
      expect(viewUserRecipe(m, undefined, "en", 2000).steps).toEqual(m.steps);
    });

    it("splits into rounds when even 1:5 does not fit", () => {
      const m = aero();
      m.coffeeG = 60;
      m.ratioN = 15;
      const v = viewUserRecipe(m, undefined, "en", 295);
      expect(v.capacity?.rounds).toBeGreaterThan(1);
      expect(v.coffeeG).toBeLessThan(60);
      expect(v.warnings.length).toBe(1);
    });
  });

  it("keeps Gaggiuino only on espresso cards", () => {
    const espresso = recommendBrew({
      method: "espresso",
      roastStyle: "light",
      drinkPlan: "rest",
      daysSinceRoast: 4,
    });
    expect(cloneFromCard(espresso).gaggiuino).toBeTruthy();
    expect(viewUserRecipe(cloneFromCard(espresso)).gaggiuino).toBeTruthy();

    const v60 = cloneFromCard(
      recommendBrew({
        method: "v60",
        roastStyle: "light",
        drinkPlan: "rest",
        daysSinceRoast: 4,
      }),
    );
    v60.gaggiuino = "Adaptive for Light Roast";
    expect(viewUserRecipe(v60).gaggiuino).toBeUndefined();
  });
});

describe("recipe files", () => {
  it("round-trips a single recipe and a pack", () => {
    const card = recommendBrew({
      method: "switch",
      roastStyle: "light",
      drinkPlan: "rest",
      daysSinceRoast: 4,
    });
    const mine = cloneFromCard(card, "Switch house");
    const one = parseRecipeFile(serializeRecipe(mine));
    expect(one).toHaveLength(1);
    expect(one[0].name).toBe("Switch house");
    expect(one[0].method).toBe("switch");
    expect(one[0].steps.length).toBeGreaterThan(0);

    const pack = parseRecipeFile(serializePack([mine, cloneFromCard(card, "Two")]));
    expect(pack).toHaveLength(2);
    expect(JSON.parse(serializeRecipe(mine)).kind).toBe(USER_RECIPE_KIND);
    expect(JSON.parse(serializePack([mine])).kind).toBe(USER_RECIPE_PACK);
  });

  it("rejects garbage and unknown methods", () => {
    expect(() => parseRecipeFile("not json")).toThrow(/not JSON/);
    expect(() => parseRecipeFile("{}")).toThrow(/not a Kaffe brew recipe/);
    expect(() => parseRecipeFile(JSON.stringify({ kind: USER_RECIPE_KIND, recipe: { method: "teapot" } }))).toThrow(
      /not a Kaffe brew recipe/,
    );
  });

  it("accepts a bare recipe object", () => {
    const [rec] = parseRecipeFile(
      JSON.stringify({
        name: "Bare",
        method: "chemex",
        coffeeG: 30,
        ratioN: 16.7,
        wantedC: 94,
        timeS: 250,
        grind: "medium-coarse",
        steps: [{ at: "0:00", title: "Bloom", detail: "60 g" }],
      }),
    );
    expect(rec.name).toBe("Bare");
    expect(rec.method).toBe("chemex");
    expect(rec.steps[0].title).toBe("Bloom");
  });
});

describe("device storage", () => {
  it("upserts, lists, imports as a new id, and deletes", () => {
    Object.defineProperty(globalThis, "localStorage", { value: memoryStorage(), configurable: true });
    const card = recommendBrew({
      method: "aeropress",
      roastStyle: "light",
      drinkPlan: "rest",
      daysSinceRoast: 4,
    });
    const mine = cloneFromCard(card, "AP house");
    upsertMine(mine);
    expect(loadMine().map((r) => r.id)).toEqual([mine.id]);

    const file = serializeRecipe(mine);
    const imported = importRecipes(file);
    expect(imported[0].id).not.toBe(mine.id);
    expect(loadMine()).toHaveLength(2);

    removeMine(mine.id);
    expect(loadMine().some((r) => r.id === mine.id)).toBe(false);
    expect(loadMine()).toHaveLength(1);
  });
});

describe("moveStep", () => {
  it("moves one step up or down and leaves the rest in order", () => {
    expect(moveStep(["a", "b", "c", "d"], 2, 1)).toEqual(["a", "c", "b", "d"]);
    expect(moveStep(["a", "b", "c", "d"], 0, 3)).toEqual(["b", "c", "d", "a"]);
  });

  it("ignores moves past either end", () => {
    const steps = ["a", "b"];
    expect(moveStep(steps, 0, -1)).toBe(steps);
    expect(moveStep(steps, 1, 2)).toBe(steps);
    expect(moveStep(steps, 1, 1)).toBe(steps);
  });
});

describe("phin (Coava)", () => {
  const card = recommendBrew({ method: "phin", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 14, locale: "en" });

  it("encodes the published recipe: 16 g / 100 g, 94-96 C, 5:30 finish", () => {
    expect(card.coffeeG).toBe(16);
    expect(card.waterG).toBe(100);
    expect(card.wantedC).toBeGreaterThanOrEqual(94.4);
    expect(card.wantedC).toBeLessThanOrEqual(96.1);
    expect(card.timeS).toBeGreaterThanOrEqual(300);
    expect(card.timeS).toBeLessThanOrEqual(360);
    expect(card.origin).toBe("Coava · phin");
  });

  it("steps: 30 g at 0:00, to 100 g at 0:45, first drip at 2:00, finish", () => {
    const [prep, bloom, pour, drip, done] = card.steps;
    expect(prep.at).not.toBe("0:00");
    expect([bloom.at, bloom.toG]).toEqual(["0:00", 30]);
    expect([pour.at, pour.fromG, pour.toG]).toEqual(["0:45", 30, 100]);
    expect(drip.at).toBe("2:00");
    expect(drip.detail).toMatch(/lift the press gently/);
    expect(done.title).toBe("Finish");
    expect(done.note).toMatch(/68 g/);
  });

  it("has Spanish copy and keeps the strong ratio when the user edits it", () => {
    const es = recommendBrew({ method: "phin", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 14, locale: "es" });
    expect(es.steps[3].detail).toMatch(/levanta la prensa/);
    const tight = recommendBrew({ method: "phin", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 14, ratio: 6 });
    expect(tight.ratioN).toBe(6);
  });
});

describe("corrected source wording", () => {
  it("Wendelboe Kalita starts the 200 g pour at 0:30 and has a drawdown", () => {
    const kalita = recommendBrew({ method: "kalita", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 14, technique: "wendelboe" });
    expect(kalita.steps[2].at).toBe("0:30");
    const tech = techniquesFor("kalita").find((x) => x.id === "wendelboe");
    expect(tech?.mechanic).not.toMatch(/by 0:30/);
    expect(tech?.mechanic).toMatch(/from ~0:30/);
    expect(techniquesFor("kalita", "es").find((x) => x.id === "wendelboe")?.mechanic).toMatch(/desde ~0:30/);
  });

  it("Peng keeps 96 then 80 C, 15 g / 210 g and pours at 0:00 / 0:30 / 1:10, done 1:45", () => {
    const peng = recommendBrew({ method: "v60", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 14, technique: "peng", coffeeG: 15 });
    expect(peng.waterG).toBe(210);
    expect(techniquesFor("v60").find((x) => x.id === "peng")?.finishC).toBe(80);
    expect(peng.steps.slice(1, 4).map((s) => s.at)).toEqual(["0:00", "0:30", "1:10"]);
    expect(peng.timeS).toBe(105);
  });
});
