import { describe, expect, it } from "vitest";
import { applyBrewCheck, parseBrewChecks } from "./checkProposal";
import { BREW_AREA } from "./skills";
import { composeSystem } from "../../../shared/lib/ai/skills/contract";
import { routeFromReply } from "../../../shared/lib/ai/skills/repair";
import { cupRatio, methodId, methodWindow, parseRecipeBlocks, recipeIssues, recipeToUser, validateRecipe } from "./recipeProposal";
import { blankRecipe, viewUserRecipe } from "../brewRecipes";
import { BREW_METHODS } from "../brewCatalogue";

const fence = (tag: string, o: unknown) => "```" + tag + "\n" + JSON.stringify(o) + "\n```";
const good = { v: 1, method: "v60", doseG: 15, ratio: 16, tempC: 94, grind: "medium", flavour: "sweet" };
const SRC = [{ title: "Page", url: "https://example.com/r" }];

describe("kaffe-recipe", () => {
  it("accepts a plain recipe and checks it ok", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", good));
    expect(p).toMatchObject({ method: "v60", doseG: 15, ratio: 16, tempC: 94, grind: "medium", flavour: "sweet" });
    expect(validateRecipe(p)).toEqual({ status: "ok", reasons: [] });
  });
  it("warns when the values are outside the method's usual window", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, ratio: 21, tempC: 75, doseG: 70, grind: "fine" }));
    const v = validateRecipe(p);
    expect(v.status).toBe("warn");
    expect(v.reasons.map((r) => r.key)).toEqual(
      expect.arrayContaining(["coach.check.ratio", "coach.check.temp", "coach.check.dose", "coach.check.grind"]),
    );
  });
  it("clamps to physical ranges and reports what it changed", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, doseG: 500, ratio: 90, tempC: 140, timeS: 5 }));
    expect(p.doseG).toBe(80);
    expect(p.ratio).toBe(22);
    expect(p.tempC).toBe(100);
    expect(p.timeS).toBe(30);
    expect(p.adjusted).toEqual(expect.arrayContaining(["doseG", "ratio", "tempC", "timeS"]));
    expect(validateRecipe(p).reasons[0].key).toBe("coach.check.adjusted");
  });
  it("clamps cold brew water to cold temperatures", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, method: "coldbrew", ratio: 8, tempC: 90 }));
    expect(p.tempC).toBe(25);
  });
  it("fills missing numbers from Kaffe's card and flags them", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { v: 1, method: "v60" }));
    expect(p.doseG).toBe(15);
    expect(p.adjusted).toEqual(expect.arrayContaining(["doseG", "ratio", "tempC", "grind"]));
  });
  it("drops unknown methods and unknown fields", () => {
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, method: "bogus" }))).toEqual([]);
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, evil: "x", __proto__: { a: 1 } }));
    expect(Object.keys(p)).not.toContain("evil");
  });
  it("strips blocks that are not version 1", () => {
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, v: 2 }))).toEqual([]);
    const { v: _v, ...noVersion } = good;
    void _v;
    expect(parseRecipeBlocks(fence("kaffe-recipe", noVersion))).toEqual([]);
  });
  it("research drops proposals without valid http(s) sources", () => {
    const opts = { requireSources: true };
    expect(parseRecipeBlocks(fence("kaffe-recipe", good), opts)).toEqual([]);
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, sources: [{ title: "x", url: "javascript:1" }] }), opts)).toEqual([]);
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, sources: SRC }), opts)[0].sources).toEqual(SRC);
  });
  it("keeps sorted, clamped pours", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, pours: [{ atS: 60, toG: 9999 }, { atS: 0, toG: 45 }, { atS: "x", toG: 1 }] }));
    expect(p.steps.map((x) => x.atS)).toEqual([0, 60]);
    expect(p.steps[1].toG).toBeLessThanOrEqual(Math.round(15 * 16 * 1.05));
  });
  it("turns into a My-recipes entry the shared-link flow can open", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, name: "Sweet", pours: [{ atS: 0, toG: 45 }] }));
    const r = recipeToUser(p, "en", "Coach recipe");
    expect(r).toMatchObject({ name: "Sweet", method: "v60", coffeeG: 15, ratioN: 16, wantedC: 94, grind: "medium", flavor: "sweet" });
    expect(r.steps).toEqual([{ at: "0:00", title: "Pour to 45 g", detail: expect.stringMatching(/Pour the last 45 g/), kind: "pour", toG: 45 }]);
    expect(recipeToUser({ ...p, steps: [] }, "es", "x").steps[0].title).toContain("Prepara con 240 g");
  });
  it("has a window for every method", () => {
    for (const m of BREW_METHODS) {
      const w = methodWindow(m.id);
      expect(w.ratio[0]).toBeLessThan(w.ratio[1]);
    }
  });
});

describe("kaffe-check (brew)", () => {
  const check = { v: 1, diagnosis: "Sour.", change: { field: "grind", from: "medium", to: "medium-fine" }, why: "Finer extracts more." };
  it("reads an applicable change", () => {
    const [c] = parseBrewChecks(fence("kaffe-check", check));
    expect(c).toMatchObject({ field: "grind", from: "medium", to: "medium-fine", applicable: true });
  });
  it("marks unknown fields and wrong types as advice only", () => {
    expect(parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "water", to: "softer" } }))[0].applicable).toBe(false);
    expect(parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "grind", to: "powder" } }))[0].applicable).toBe(false);
    expect(parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "tempC", to: "hot" } }))[0].applicable).toBe(false);
  });
  it("drops version, diagnosis and shape problems", () => {
    expect(parseBrewChecks(fence("kaffe-check", { ...check, v: 2 }))).toEqual([]);
    expect(parseBrewChecks(fence("kaffe-check", { ...check, diagnosis: "" }))).toEqual([]);
    expect(parseBrewChecks(fence("kaffe-check", { v: 1, diagnosis: "x" }))).toEqual([]);
  });
  it("applies one change, clamped", () => {
    const base = blankRecipe("v60", "x");
    const [grind] = parseBrewChecks(fence("kaffe-check", check));
    expect(applyBrewCheck(base, grind)?.grind).toBe("medium-fine");
    const [temp] = parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "tempC", to: 250 } }));
    expect(applyBrewCheck(base, temp)?.wantedC).toBe(100);
    const [dose] = parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "doseG", to: 1 } }));
    expect(applyBrewCheck(base, dose)?.coffeeG).toBe(5);
    const [info] = parseBrewChecks(fence("kaffe-check", { ...check, change: { field: "water", to: 3 } }));
    expect(applyBrewCheck(base, info)).toBeNull();
  });
});

describe("recipe steps", () => {
  it("every step has a description, a pour target and a kind; a pour note wins over the default", () => {
    const [p] = parseRecipeBlocks(
      fence("kaffe-recipe", { ...good, method: "kalita", pours: [{ atS: 0, toG: 45 }, { atS: 45, toG: 150, note: "Spiral out from the centre" }, { atS: 90, toG: 248 }] }),
    );
    const r = recipeToUser(p, "en", "x");
    expect(r.steps.map((s) => s.kind)).toEqual(["bloom", "pour", "pour"]);
    expect(r.steps.map((s) => s.toG)).toEqual([45, 150, 248]);
    expect(r.steps[1].fromG).toBe(45);
    expect(r.steps[1].detail).toBe("Spiral out from the centre");
    expect(r.steps[0].detail).toMatch(/bloom until 0:45/);
    expect(r.steps[2].detail).toMatch(/last 98 g/);
    expect(r.steps.every((s) => s.detail.length > 10)).toBe(true);
  });
  it("a recipe without pours still gets one described step", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", good));
    const [step] = recipeToUser(p, "es", "x").steps;
    expect(step.detail).toMatch(/Agrega los \d+ g de agua/);
  });
});

describe("rich cards", () => {
  const rich = {
    ...good,
    doseG: 13,
    ratio: 18,
    about: "Champion structure, adapted.",
    credit: "Adapted from a 2025 champion",
    prep: "Rinse and preheat.",
    water: "Soft water, about 60 ppm.",
    steps: [
      { atS: 0, kind: "bloom", toG: 30, endS: 30, title: "First bloom", detail: "Pour 30 g in a slow spiral.", motion: "spiral" },
      { atS: 30, kind: "pour", toG: 120, detail: "Centre pour at 2 g/s." },
      { atS: 90, kind: "pour", toG: 210, detail: "Switch the kettle to 80 °C and finish." },
      { atS: 100, kind: "pour", toG: 100, detail: "A target lower than before keeps its text only." },
      { atS: 140, kind: "wait", detail: "Let it drain." },
      { atS: 150, kind: "dance", detail: "Unknown kinds become waits." },
    ],
    tips: ["Sour: finer.", "Bitter: coarser."],
  };
  it("the ratio follows the pours when they disagree, and says it was adjusted", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", rich));
    expect(p.ratio).toBe(16.2);
    expect(p.adjusted).toContain("ratio");
    expect(validateRecipe(p).status).toBe("warn");
  });
  it("builds a full card: prep and water first, described steps with targets, tips last", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", rich));
    const r = recipeToUser(p, "en", "x");
    expect(r.mechanic).toBe("Champion structure, adapted.");
    expect(r.origin).toMatch(/^Adapted from a 2025 champion · You · /);
    expect(r.steps[0]).toMatchObject({ at: "Prep", detail: "Rinse and preheat. Water: Soft water, about 60 ppm." });
    expect(r.steps[1]).toMatchObject({ kind: "bloom", toG: 30, pourEndS: 30, motion: "spiral", title: "First bloom" });
    expect(r.steps[3]).toMatchObject({ kind: "pour", toG: 210, fromG: 120 });
    expect(r.steps[4].toG).toBeUndefined();
    expect(r.steps[6]).toMatchObject({ kind: "wait", title: "Wait" });
    expect(r.steps[r.steps.length - 1]).toMatchObject({ kind: "serve", detail: "Sour: finer. Bitter: coarser." });
    expect(r.steps.every((s) => s.detail.length > 5)).toBe(true);
  });
});

describe("empty sources", () => {
  it("an empty sources list is no sources, not a broken block (only research needs them)", () => {
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, sources: [] }))).toHaveLength(1);
    expect(parseRecipeBlocks(fence("kaffe-recipe", { ...good, sources: [] }), { requireSources: true })).toHaveLength(0);
    // Outside research a bad source is dropped, not the recipe.
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...good, sources: [{ url: "javascript:x" }] }));
    expect(p.sources).toEqual([]);
  });
});

describe("apply check rescales pours", () => {
  it("a dose change moves every pour target and the grams in the text", () => {
    const base = {
      ...blankRecipe("v60"),
      coffeeG: 15,
      ratioN: 16.7,
      steps: [
        { at: "0:00", title: "Bloom", detail: "Pour to 50 g", toG: 50 },
        { at: "0:45", title: "Pour", detail: "Pour to 250 g", fromG: 50, toG: 250 },
      ],
    };
    const [check] = parseBrewChecks(fence("kaffe-check", { v: 1, diagnosis: "weak", change: { field: "doseG", to: 18 } }));
    const next = applyBrewCheck(base, check)!;
    expect(next.coffeeG).toBe(18);
    expect(next.steps[1].toG).toBe(300);
    expect(next.steps[1].detail).toBe("Pour to 300 g");
    expect(next.steps[0].toG).toBe(60);
    expect(base.steps[1].toG).toBe(250);
  });
  it("a grind change leaves the pours alone", () => {
    const base = { ...blankRecipe("v60"), steps: [{ at: "0:00", title: "Pour", detail: "Pour to 250 g", toG: 250 }] };
    const [check] = parseBrewChecks(fence("kaffe-check", { v: 1, diagnosis: "sour", change: { field: "grind", to: "fine" } }));
    expect(applyBrewCheck(base, check)!.steps).toBe(base.steps);
  });
});

describe("brew area", () => {
  it("counts every readable block, whatever the skill", () => {
    expect(BREW_AREA.countValid(fence("kaffe-recipe", good))).toBe(1);
    expect(BREW_AREA.countValid(fence("kaffe-check", { v: 1, diagnosis: "x", change: { field: "grind", to: "fine" } }))).toBe(1);
    expect(BREW_AREA.countValid(fence("kaffe-recipe", { ...good, v: 2 }))).toBe(0);
    expect(BREW_AREA.countValid("just prose")).toBe(0);
  });
  it("a recipe keeps only valid sources; research still needs one", () => {
    expect(BREW_AREA.countValid(fence("kaffe-recipe", { ...good, sources: [{ title: "x", url: "ftp://x" }] }))).toBe(1);
    expect(BREW_AREA.countValid(fence("kaffe-recipe", { ...good, sources: [{ title: "x", url: "ftp://x" }] }), { requireSources: true })).toBe(0);
    expect(BREW_AREA.countValid(fence("kaffe-recipe", { ...good, sources: SRC }))).toBe(1);
  });
  it("routes a reply to the skill its block belongs to", () => {
    expect(routeFromReply(fence("kaffe-recipe", good), BREW_AREA).skill?.id).toBe("design-recipe");
    expect(routeFromReply(fence("kaffe-recipe", { ...good, sources: SRC }), BREW_AREA).skill?.id).toBe("research");
    expect(routeFromReply(fence("kaffe-check", { v: 1, diagnosis: "x", change: { field: "grind", to: "fine" } }), BREW_AREA).skill?.id).toBe("fix-my-cup");
    expect(routeFromReply("no block", BREW_AREA).skill).toBeNull();
  });
  it("with web search on, a recipe without sources is not valid (repair, then no action)", () => {
    const web = { ...BREW_AREA, requireSources: true };
    expect(routeFromReply(fence("kaffe-recipe", good), web)).toMatchObject({ skill: null, fenced: 1, valid: 0 });
    expect(routeFromReply(fence("kaffe-recipe", { ...good, sources: SRC }), web).skill?.id).toBe("research");
    // A diagnosis needs no sources even when the chat searched the web.
    expect(routeFromReply(fence("kaffe-check", { v: 1, diagnosis: "x", change: { field: "grind", to: "fine" } }), web).valid).toBe(1);
  });
  it("sees an unreadable block as fenced but not valid, so it can be repaired", () => {
    expect(routeFromReply(fence("kaffe-recipe", { ...good, v: 2 }), BREW_AREA)).toMatchObject({ skill: null, fenced: 1, valid: 0 });
    expect(routeFromReply("```kaffe-recipe\n{bad\n```", BREW_AREA)).toMatchObject({ fenced: 1, valid: 0 });
  });
  it("offers every brew skill in the prompt, with the method ids", () => {
    const system = composeSystem({ base: BREW_AREA.base, locale: "en", skills: BREW_AREA.skills });
    for (const id of ["design-recipe", "fix-my-cup", "research", "v60"]) expect(system).toContain(id);
  });
});

describe("flavour goals", () => {
  it("recognises Kaffe ids and names, at most two, and keeps other words as text", async () => {
    const { flavourIds } = await import("./recipeProposal");
    expect(flavourIds("lightSweet, Floral, body")).toEqual(["lightSweet", "floral"]);
    expect(flavourIds("Light Sweet")).toEqual(["lightSweet"]);
    expect(flavourIds("sweet and round")).toEqual([]);
    const [p] = parseRecipeBlocks("```kaffe-recipe\n" + JSON.stringify({ ...good, flavour: "juicy, bright" }) + "\n```");
    expect(p.flavours).toEqual(["juicy", "bright"]);
    expect(recipeToUser(p, "es", "x").flavor).toBe("Acidez jugosa, Acidez brillante");
  });
});

describe("a Gemini reply with a ``json fence", () => {
  const recipe = {
    v: 1, name: "Hedrick V60 Double Bloom", method: "v60", doseG: 15, ratio: 16.7, tempC: 93, grind: "medium-coarse",
    flavour: ["clean", "balance"], timeS: 150, about: "Adapted double bloom.", prep: "Rinse the paper.",
    steps: [
      { atS: 0, kind: "bloom", toG: 45, endS: 15, title: "First Bloom", detail: "Pour 45 g.", motion: "spiral" },
      { atS: 45, kind: "bloom", toG: 100, endS: 60, title: "Second Bloom", detail: "Pour to 100 g.", motion: "center" },
      { atS: 90, kind: "pour", toG: 251, endS: 110, title: "Final Pour", detail: "Pour to 251 g.", motion: "spiral" },
      { atS: 110, kind: "wait", toG: 251, endS: 150, title: "Drawdown", detail: "Let it drain." },
    ],
    tips: ["Coarser if bitter."],
  };
  const reply = "Here is your recipe card for the Hedrick V60 Double Bloom.\n\n``json " + JSON.stringify(recipe) + " ``";
  it("becomes a recipe card routed to design-recipe", () => {
    expect(parseRecipeBlocks(reply)).toHaveLength(1);
    const r = routeFromReply(reply, BREW_AREA);
    expect(r.skill?.id).toBe("design-recipe");
    expect(r.valid).toBe(1);
  });
});

describe("what small models write (Gemini flash-lite, Spanish chats)", () => {
  const raw = (body: string) => "Aquí tienes una receta:\n\n```kaffe-recipe\n" + body + "\n```\n\n¿Alguna duda?";
  const base = '"v": 1, "name": "Concentrado", "method": "aeropress", "doseG": 18, "ratio": 14, "tempC": 90, "grind": "medium-fine", "flavour": "bright"';
  it.each([
    ["display-name method", `{${base.replace('"aeropress"', '"AeroPress"')}}`],
    ["method with extra words", `{${base.replace('"aeropress"', '"Aeropress invertida"')}}`],
    ['"v" as a string', `{${base.replace('"v": 1', '"v": "1"')}}`],
    ["trailing comma", `{${base},}`],
    ["line comment", `{${base}, // tiempo total\n "timeS": 120}`],
    ["curly quotes", `{${base.replace(/"/g, "\u201C")}}`],
    ["sources without a link", `{${base}, "sources": [{ "title": "Tetsu Kasuya" }]}`],
    ["sources as plain strings", `{${base}, "sources": ["World AeroPress Championship"]}`],
    ["ratio written 1:14", `{${base.replace('"ratio": 14', '"ratio": "1:14"')}}`],
  ])("still reads a card with %s", (_name, body) => {
    const [p] = parseRecipeBlocks(raw(body));
    expect(p).toMatchObject({ method: "aeropress", doseG: 18, ratio: 14 });
    expect(BREW_AREA.countValid(raw(body))).toBe(1);
  });
  it("maps names and Spanish words to method ids, longest match first", () => {
    expect(methodId("Hario V60")).toBe("v60");
    expect(methodId("Prensa francesa")).toBe("frenchpress");
    expect(methodId("Sifón")).toBe("siphon");
    expect(methodId("Kalita Wave 185")).toBe("kalita");
    expect(methodId("tetera")).toBeNull();
    expect(methodId(3)).toBeNull();
  });
  it("tells the reformat request what was wrong", () => {
    const bad = raw(`{${base.replace('"aeropress"', '"tetera japonesa"')}}`);
    expect(BREW_AREA.countValid(bad)).toBe(0);
    expect(recipeIssues(bad)[0]).toContain('"method" must be one of: v60');
    const route = routeFromReply(bad, BREW_AREA);
    expect(route.issues.join(" ")).toContain("tetera japonesa");
    expect(routeFromReply(raw("{ not json"), BREW_AREA).issues[0]).toContain("not valid JSON");
    expect(routeFromReply(raw(`{${base}}`), BREW_AREA).issues).toEqual([]);
  });
});

describe("any recipe gets Kaffe's structure", () => {
  // The AeroPress concentrate a Gemini chat produced: a valve motion on an AeroPress, its own serve at 2:15 and timeS 2:30.
  const aero = {
    v: 1, method: "aeropress", doseG: 36, ratio: 7, tempC: 92, grind: "medium-fine", flavour: "acidity", timeS: 150,
    steps: [
      { atS: 0, kind: "bloom", toG: 72, title: "Bloom" },
      { atS: 30, kind: "wait", motion: "open", title: "Infusión" },
      { atS: 90, kind: "flip", endS: 120, title: "Girar y presionar" },
      { atS: 135, kind: "serve", title: "Diluir y servir" },
    ],
    tips: ["Si sabe fuerte, añade agua."],
  };
  it("has one ending, the tips behind its (i), and a brew time that ends there", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", aero));
    expect(p.timeS).toBe(135);
    expect(p.steps.find((s) => s.title === "Infusión")?.motion).toBeUndefined();
    const user = recipeToUser(p, "es", "x");
    expect(user.steps.filter((s) => s.kind === "serve")).toHaveLength(1);
    const last = user.steps[user.steps.length - 1];
    expect(last).toMatchObject({ kind: "serve", title: "Diluir y servir", at: "2:15" });
    expect(last.note).toContain("Si sabe fuerte");
    expect(user.timeS).toBe(135);
  });
  it("turns early serves into waits and drops moves the brewer cannot do", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", {
      ...good, timeS: 100,
      steps: [
        { atS: 0, kind: "bloom", toG: 45 },
        { atS: 40, kind: "serve", title: "Too early" },
        { atS: 60, kind: "flip", motion: "press" },
        { atS: 90, kind: "pour", toG: 240, endS: 150 },
      ],
    }));
    expect(p.steps.map((s) => s.kind)).toEqual(["bloom", "wait", "wait", "pour"]);
    expect(p.steps[2].motion).toBeUndefined();
    // No serve: the brew lasts until the last pour finishes, and the tips (if any) become the one ending.
    expect(p.timeS).toBe(150);
    const user = recipeToUser({ ...p, tips: ["Finer if sour."] }, "en", "x");
    expect(user.steps.filter((s) => s.kind === "serve")).toHaveLength(1);
    expect(user.steps[user.steps.length - 1]).toMatchObject({ kind: "serve", at: "2:30" });
  });
  it("moves a serve that comes before the previous step finished to its end", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", {
      ...good, method: "aeropress", steps: [{ atS: 60, kind: "press", endS: 110 }, { atS: 100, kind: "serve" }],
    }));
    expect(p.steps[1]).toMatchObject({ kind: "serve", atS: 110 });
    expect(p.timeS).toBe(110);
  });
});

describe("concentrate + bypass (a batch bigger than the brewer)", () => {
  const press = { v: 1, method: "frenchpress", doseG: 40, tempC: 94, grind: "medium-coarse", flavour: "body" };
  const frenchSteps = [
    { atS: 0, kind: "pour", toG: 200, detail: "All the water." },
    { atS: 240, kind: "press", detail: "Plunge slowly." },
    { atS: 260, kind: "serve", detail: "Serve." },
  ];
  it("keeps a 1:5 concentrate in a small French press when a bypass is named, and adds the bypass step", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...press, ratio: "1:5", bypassG: 440, steps: frenchSteps }));
    expect(p.ratio).toBe(5);
    expect(p.bypassG).toBe(440);
    expect(p.adjusted).toEqual([]);
    expect(cupRatio(p)).toBe(16);
    expect(validateRecipe(p).status).toBe("ok");
    expect(p.steps.map((s) => s.kind)).toEqual(["pour", "press", "pour", "serve"]);
    expect(p.steps[2]).toMatchObject({ toG: 640, bypass: true });
    const r = recipeToUser(p, "en", "x");
    expect(r).toMatchObject({ ratioN: 16, bypassG: 440 });
    const view = viewUserRecipe(r);
    expect(view.waterG).toBe(200);
    expect(view.cupG).toBe(640);
    expect(r.steps.find((s) => s.toG === 640)).toMatchObject({ fromG: 200, title: "Bypass: add 440 g" });
  });
  it("without a bypass the ratio keeps the method's limits", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", { ...press, ratio: 5 }));
    expect(p.ratio).toBe(10);
    expect(p.bypassG).toBeUndefined();
    expect(p.adjusted).toContain("ratio");
  });
  it("reads a bypass written only in the steps (a pour after the press), AeroPress Go for four", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", {
      v: 1, method: "aeropress", doseG: 30, ratio: 7, tempC: 92, grind: "medium",
      steps: [
        { atS: 0, kind: "pour", toG: 210 },
        { atS: 90, kind: "flip" },
        { atS: 100, kind: "press", endS: 130 },
        { atS: 140, kind: "pour", toG: 480, title: "Dilute", detail: "Hot water into the carafe." },
        { atS: 150, kind: "serve" },
      ],
    }));
    expect(p).toMatchObject({ ratio: 7, bypassG: 270, adjusted: [] });
    expect(p.steps.filter((s) => s.bypass)).toHaveLength(1);
    expect(p.steps.filter((s) => s.toG === 480)).toHaveLength(1);
  });
  it("a tared bypass pour (0 → bypass into the carafe) reads on from the brew water", () => {
    const [p] = parseRecipeBlocks(fence("kaffe-recipe", {
      v: 1, method: "aeropress", doseG: 30, ratio: 7, bypassG: 270, tempC: 92, grind: "medium",
      steps: [{ atS: 0, kind: "pour", toG: 210 }, { atS: 100, kind: "press" }, { atS: 140, kind: "pour", toG: 270, title: "Bypass" }],
    }));
    expect(p.bypassG).toBe(270);
    expect(p.steps.find((s) => s.bypass)?.toG).toBe(480);
  });
  it("follows the brew pours when the model wrote the cup ratio, and caps a bypass that makes the cup too weak", () => {
    const [cup] = parseRecipeBlocks(fence("kaffe-recipe", { ...press, ratio: 16, bypassG: 440, steps: frenchSteps }));
    expect(cup.ratio).toBe(5);
    expect(cup.adjusted).toContain("ratio");
    const [weak] = parseRecipeBlocks(fence("kaffe-recipe", { ...press, ratio: 5, bypassG: 2000 }));
    expect(cupRatio(weak)).toBe(22);
    expect(weak.adjusted).toContain("bypassG");
    const [thick] = parseRecipeBlocks(fence("kaffe-recipe", { ...press, ratio: 2, bypassG: 400 }));
    expect(thick.ratio).toBe(4);
  });
  it("a ratio check on a bypass recipe moves the bypass with the water", () => {
    const base = { ...blankRecipe("aeropress"), coffeeG: 30, ratioN: 16, bypassG: 270, steps: [{ at: "0:00", title: "Brew", detail: "", toG: 210 }] };
    const [check] = parseBrewChecks(fence("kaffe-check", { v: 1, diagnosis: "strong", change: { field: "ratio", to: 17.6 } }));
    const next = applyBrewCheck(base, check)!;
    expect(next.bypassG).toBe(297);
  });
});
