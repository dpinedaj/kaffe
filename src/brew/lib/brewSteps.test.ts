import { describe, expect, it } from "vitest";
import { BREW_METHODS, INSTANT_KINDS, stepMotion, techniquesFor, type BrewMethod, type BrewStep } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import { stepSeconds } from "./brewTimer";

/** Every method x technique x language the app can build, for a fresh light roast and a rested dark one. */
function allRecipes(): { id: string; steps: BrewStep[] }[] {
  const out: { id: string; steps: BrewStep[] }[] = [];
  for (const m of BREW_METHODS) {
    const techs = techniquesFor(m.id).map((t) => t.id);
    for (const technique of [undefined, ...techs]) {
      for (const locale of ["en", "es"] as const) {
        for (const [roastStyle, daysSinceRoast] of [["light", 4], ["dark", 20]] as const) {
          const card = recommendBrew({ method: m.id, roastStyle, drinkPlan: "rest", daysSinceRoast, technique, locale });
          out.push({ id: `${m.id}/${technique ?? "default"}/${locale}/${roastStyle}`, steps: card.steps });
        }
      }
    }
  }
  return out;
}

/** m:ss clocks written inside a step's text ("flip at 1:30"). */
function clocksIn(text: string): number[] {
  return [...text.matchAll(/(?<![\d:])(\d{1,2}):([0-5]\d)(?![\d:])/g)].map((m) => Number(m[1]) * 60 + Number(m[2]));
}

describe("built-in recipe steps", () => {
  const recipes = allRecipes();

  it("never mention a time earlier than the card they sit on", () => {
    for (const { id, steps } of recipes) {
      for (const step of steps) {
        const start = stepSeconds(step.at);
        if (start == null) continue;
        for (const s of clocksIn(step.detail)) {
          expect(s, `${id} · ${step.at} ${step.title}: "${step.detail}"`).toBeGreaterThanOrEqual(start);
        }
      }
    }
  });

  it("keep pour fields off instant actions and give every pour a window inside its card", () => {
    let pours = 0;
    for (const { id, steps } of recipes) {
      steps.forEach((step, i) => {
        const where = `${id} · ${step.at} ${step.title}`;
        if (step.kind && INSTANT_KINDS.includes(step.kind)) {
          expect(step.toG, where).toBeUndefined();
          expect(step.fromG, where).toBeUndefined();
          expect(step.pourEndS, where).toBeUndefined();
          return;
        }
        if (step.toG == null) return;
        pours++;
        const start = stepSeconds(step.at)!;
        expect(step.fromG, where).toBeDefined();
        expect(step.toG, where).toBeGreaterThan(step.fromG!);
        expect(step.pourEndS, where).toBeGreaterThan(start);
        const next = steps.slice(i + 1).map((s) => stepSeconds(s.at)).find((s) => s != null && s > start);
        if (next != null) expect(step.pourEndS!, where).toBeLessThanOrEqual(next);
      });
    }
    expect(pours).toBeGreaterThan(100);
  });

  it("animate the same kind of step the same way in every recipe", () => {
    const always = ["swirl", "stir", "press", "flip", "open", "close", "remove", "serve"];
    const pourless: BrewMethod[] = ["espresso", "coldbrew", "moka", "batch", "cupping"];
    for (const { id, steps } of recipes) {
      const method = id.split("/")[0] as BrewMethod;
      for (const step of steps) {
        const animated = step.kind != null && (always.includes(step.kind) || ((step.kind === "pour" || step.kind === "bloom") && !pourless.includes(method)));
        if (animated) expect(stepMotion(step, method), `${id} · ${step.at} ${step.title} (${step.kind})`).toBeDefined();
      }
    }
  });

  it("falls back to a kind default only when the recipe sets no motion", () => {
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "bloom" }, "v60")).toBe("swirl");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "bloom" }, "phin")).toBe("spiral");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "pour", motion: "center" }, "v60")).toBe("center");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "pour" }, "espresso")).toBeUndefined();
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "remove" }, "moka")).toBe("remove");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "open" }, "switch")).toBe("open");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "close" }, "clever")).toBe("close");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "serve" }, "espresso")).toBe("decant");
    expect(stepMotion({ at: "0:00", title: "", detail: "", kind: "wait" }, "v60")).toBeUndefined();
  });

  it("sets the characteristic motion on the compound and mixed steps", () => {
    const steps = (method: Parameters<typeof recommendBrew>[0]["method"], technique: string) =>
      recommendBrew({ method, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, technique, locale: "en" }).steps;
    expect(steps("frenchpress", "hoffmann").find((s) => /break/i.test(s.title))?.motion).toBe("break");
    expect(steps("frenchpress", "wendelboe").find((s) => /skim/i.test(s.title))?.motion).toBe("skim");
    expect(steps("cupping", "sca").find((s) => /break/i.test(s.title))?.motion).toBe("break");
    expect(steps("siphon", "sprudge").find((s) => /^stir$/i.test(s.title))?.motion).toBe("stir-round");
    expect(stepMotion(steps("coldbrew", "rtd").at(-1)!, "coldbrew")).toBe("decant");
  });

  it("uses the published end times on the Hoffmann V60", () => {
    const card = recommendBrew({ method: "v60", roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, technique: "hoffmann", locale: "en" });
    const main = card.steps.find((s) => s.title === "Main pour")!;
    const finish = card.steps.find((s) => s.title === "Finish pour")!;
    expect(main.pourEndS).toBe(75);
    expect(finish.pourEndS).toBe(105);
    expect(finish.toG).toBe(card.waterG);
    expect(main.motion).toBe("spiral");
  });

  it("agree between card time and text for the reported mismatches", () => {
    const find = (method: Parameters<typeof recommendBrew>[0]["method"], technique: string, title: RegExp) =>
      recommendBrew({ method, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, technique, locale: "en" }).steps.find((s) => title.test(s.title))!;
    expect(find("aeropress", "little", /flip/i).at).toBe("1:30");
    expect(find("clever", "gina", /drain/i).detail).not.toMatch(/cut drips/i);
    expect(find("switch", "double", /drain/i).detail).not.toMatch(/1:05/);
  });

  const SERVE_EN = /\b(serve|lift|remove|decant|pour (it |everything )?(into|off)|drink|slurp)\b/i;
  const SERVE_ES = /\b(sirve|servir|levanta|levántalo|retira|retíralo|decanta|bebe|beber|sorbe)\b/i;

  it("keep the author out of step text", () => {
    for (const { id, steps } of recipes) {
      for (const step of steps) {
        const text = `${step.title} ${step.detail}`;
        expect(text, `${id} · ${step.at} ${step.title}`).not.toMatch(/\b(he|she) (was|uses|aims)\b/i);
        expect(text, `${id} · ${step.at} ${step.title}`).not.toMatch(/\b(él|ella) (usa|busca|apunta|era)\b|\ba (él|ella) le toma/i);
      }
    }
  });

  it("never print a temperature twice in a row or leave a placeholder behind", () => {
    for (const { id, steps } of recipes) {
      for (const step of steps) {
        const where = `${id} · ${step.at} ${step.title}: "${step.detail}"`;
        expect(step.detail, where).not.toMatch(/\((\d+) °C\)\s*\(\1 °C\)/);
        expect(step.detail, where).not.toMatch(/(\d+) °C\s*\(\1 °C\)/);
        expect(step.detail, where).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it("end every recipe on a serve / lift / remove action", () => {
    for (const { id, steps } of recipes) {
      const timed = steps.filter((s) => stepSeconds(s.at) != null);
      const last = timed.reduce((a, b) => (stepSeconds(b.at)! >= stepSeconds(a.at)! ? b : a));
      const words = id.includes("/es/") ? SERVE_ES : SERVE_EN;
      const ok = last.kind === "remove" || last.kind === "serve" || words.test(last.detail);
      expect(ok, `${id} · ${last.at} ${last.title}: "${last.detail}"`).toBe(true);
    }
  });

  it("give every pour a window at a speed a kettle can do (2-10 g/s)", () => {
    for (const { id, steps } of recipes) {
      for (const step of steps) {
        if (step.toG == null) continue;
        const where = `${id} · ${step.at} ${step.title}`;
        expect(step.pourEndS, where).toBeDefined();
        const start = stepSeconds(step.at)!;
        const rate = (step.toG - (step.fromG ?? 0)) / (step.pourEndS! - start);
        expect(rate, where).toBeGreaterThanOrEqual(2);
        expect(rate, where).toBeLessThanOrEqual(10);
      }
    }
  });

  it("label cold brew in hours, not as mm:ss over an hour", () => {
    let cold = 0;
    for (const { id, steps } of recipes.filter((r) => r.id.startsWith("coldbrew/"))) {
      for (const step of steps) {
        expect(step.at, id).not.toMatch(/^\d{3,}:\d{2}/);
        if (/ h$/.test(step.at)) cold++;
      }
    }
    expect(cold).toBeGreaterThan(0);
    expect(stepSeconds("16 h")).toBe(57600);
    expect(stepSeconds("5 h")).toBe(18000);
  });

  it("reads the same from a built-in bloom with its pour style taken off, in both languages", () => {
    const notToSwirl = /(do not swirl|no swirl|no gires|sin revolver ni girar)/i;
    let found = 0;
    for (const { id, steps } of recipes) {
      const method = id.split("/")[0] as BrewMethod;
      for (const { motion: _stored, ...step } of steps.filter((s) => s.kind === "bloom" && notToSwirl.test(s.detail))) {
        found++;
        expect(stepMotion(step, method), `${id} · ${step.at} ${step.title}`).toBe("center");
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it("never swirls a step whose English text says not to swirl", () => {
    // The Hedrick blooms say "Do not swirl", the Winton bloom "No stir, no swirl".
    const notToSwirl = /(do not|don't|no) swirl/i;
    let found = 0;
    for (const { id, steps } of recipes.filter((r) => r.id.includes("/en/"))) {
      const method = id.split("/")[0] as BrewMethod;
      for (const step of steps.filter((s) => notToSwirl.test(s.detail))) {
        found++;
        expect(stepMotion(step, method), `${id} · ${step.at} ${step.title}`).not.toBe("swirl");
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it("shows the centre pour on a saved bloom with no pour style whose text says not to swirl", () => {
    // Copies saved before the built-in blooms stored a pour style: only their text says it.
    const bloom = (detail: string): BrewStep => ({ at: "0:00", title: "Bloom", detail, kind: "bloom" });
    for (const detail of [
      "45 g at 93 °C in about 9 s. Do not swirl. 45 s.",
      "45 g a 93 °C en unos 9 s. No gires. 45 s.",
      "60 g at 93 °C, centre-out. No stir, no swirl. ~30 s.",
      "60 g a 93 °C, del centro hacia afuera. Sin revolver ni girar. ~30 s.",
      "Don’t swirl.",
    ]) {
      expect(stepMotion(bloom(detail), "v60"), detail).toBe("center");
    }
    for (const detail of [
      "Pour 45 g. Swirl until the bed is wet.",
      "45 g, gentle swirl. No stir.",
      "Vierte 45 g y gira suavemente. Sin revolver.",
      "Do not swirl too hard.",
      "No gires con fuerza.",
      "45 g at 93 °C. Wait 45 s.",
      "",
    ]) {
      expect(stepMotion(bloom(detail), "v60"), detail).toBe("swirl");
    }
    // A stored pour style wins, and brewers without a swirl card keep theirs.
    expect(stepMotion({ ...bloom("Do not swirl."), motion: "swirl" }, "v60")).toBe("swirl");
    expect(stepMotion(bloom("Do not swirl."), "phin")).toBe("spiral");
  });

  it("put clocks on the lever espresso phases and give Stanica a flip and Kyoto a valve step", () => {
    const find = (method: Parameters<typeof recommendBrew>[0]["method"], technique: string) =>
      recommendBrew({ method, roastStyle: "light", drinkPlan: "rest", daysSinceRoast: 20, technique, locale: "en" }).steps;
    for (const title of ["3 bar until drips", "To ~8.5 bar", "Spring"]) {
      expect(stepSeconds(find("espresso", "londinium").find((s) => s.title === title)!.at), title).not.toBeNull();
    }
    expect(find("aeropress", "stanica").some((s) => s.kind === "flip")).toBe(true);
    expect(find("coldbrew", "kyoto").some((s) => s.kind === "open")).toBe(true);
  });
});
