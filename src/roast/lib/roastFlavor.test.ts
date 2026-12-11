import { describe, expect, it } from "vitest";
import { defaultIntent, generateProfile, type GeneratedRoast, type RoastIntent } from "./generate";
import { valueAtTime } from "./curve";
import { originById, recommendFlavor, varietyById } from "../../shared/lib/knowledge";

type Flavors = RoastIntent["flavors"];
const STYLE_LEVEL = { light: 1.6, medium: 3.2 } as const;

const gen = (base: RoastIntent, flavors: Flavors): GeneratedRoast => generateProfile({ ...base, flavors });
const maillard = (g: GeneratedRoast) => g.mailTime;
const endFan = (g: GeneratedRoast) => valueAtTime(g.fanPoly, g.totalTime) ?? 0;
const rorAt = (g: GeneratedRoast, t: number) => (((valueAtTime(g.roastPoly, t + 1) ?? 0) - (valueAtTime(g.roastPoly, t - 1) ?? 0)) / 2) * 60;
const f = (id: string, weight = 1) => ({ id, weight }) as Flavors[number];

const bases: { name: string; intent: RoastIntent; style: "light" | "medium" }[] = [];
for (const style of ["light", "medium"] as const)
  for (const process of ["washed", "natural"] as const)
    for (const [varietyId, altitudeM] of [["castillo", 1550], ["sl28", 1800], ["pink-bourbon", 1800]] as const)
      bases.push({
        name: `${style}/${process}/${varietyId}`,
        intent: { ...defaultIntent(), roastStyle: style, level: STYLE_LEVEL[style], process, varietyId, altitudeM, flavors: [] },
        style,
      });

describe("flavor theory (docs/ROAST-MODEL.md §8)", () => {
  for (const { name, intent, style } of bases) {
    describe(name, () => {
      const none = gen(intent, []);
      const S = 3; // seconds of tolerance on interpolated comparisons
      // Medium/dark development is capped by the 5 °C/min RoR floor (KAF-17): a flavor that lifts
      // crack on a drop that cannot rise further (medium stops at 213.8 °C) gets less room, so the
      // seconds comparison only holds while the floor is not the binding constraint.
      const free = (g: GeneratedRoast) => style === "light" || g.devSlope >= 5.6;

      it("volatile goals (floral, fruity, bright) shorten, cool and lighten vs no flavor — §8 'Floral, fruity, bright, juicy: steeper drying and Maillard, shorter development'", () => {
        for (const id of ["floral", "fruity", "bright"]) {
          const g = gen(intent, [f(id)]);
          expect(maillard(g), `${id} Maillard`).toBeLessThanOrEqual(maillard(none) + 0.5);
          expect(g.devTime, `${id} dev`).toBeLessThanOrEqual(none.devTime + 0.5);
          expect(g.totalTime, `${id} total`).toBeLessThanOrEqual(none.totalTime + 0.5);
          expect(g.firstCrackTemp, `${id} FC`).toBeLessThanOrEqual(none.firstCrackTemp + 0.05);
          expect(g.doseRatio, `${id} dose`).toBeLessThanOrEqual(none.doseRatio + 0.005);
          expect(endFan(g), `${id} fan`).toBeGreaterThanOrEqual(endFan(none) - 1);
        }
      });

      it("heavy goals (body, deepSweet) lengthen Maillard, push crack up and ease the fan — §8 'Deep sweet and body: longer Maillard, more development'", () => {
        for (const id of ["body", "deepSweet"]) {
          const g = gen(intent, [f(id)]);
          expect(maillard(g), `${id} Maillard`).toBeGreaterThanOrEqual(maillard(none) - 0.5);
          // Light develops by RoR with a floor, so equal development is allowed there.
          if (free(g)) expect(g.devTime, `${id} dev`).toBeGreaterThanOrEqual(none.devTime - 0.5);
          expect(g.firstCrackTemp, `${id} FC`).toBeGreaterThanOrEqual(none.firstCrackTemp - 0.05);
          expect(endFan(g), `${id} fan`).toBeLessThanOrEqual(endFan(none) + 1);
          if (style === "light") {
            expect(g.doseRatio, `${id} dose`).toBeLessThanOrEqual(1.25 + 0.01);
            if (g.doseRatio > 1.15) expect(g.doseCapMet).toBe(false);
          }
        }
      });

      it("juicy sits between fruity and lightSweet on Maillard time (±3 s)", () => {
        const fruity = maillard(gen(intent, [f("fruity")]));
        const sweet = maillard(gen(intent, [f("lightSweet")]));
        const juicy = maillard(gen(intent, [f("juicy")]));
        expect(juicy).toBeGreaterThanOrEqual(Math.min(fruity, sweet) - S);
        expect(juicy).toBeLessThanOrEqual(Math.max(fruity, sweet) + S);
      });

      it("winey starts slower, not flattened: drying time ≥ none", () => {
        expect(gen(intent, [f("winey")]).dryTime).toBeGreaterThanOrEqual(none.dryTime - 0.5);
      });

      it("lightSweet keeps Maillard at least as long as fruity", () => {
        expect(maillard(gen(intent, [f("lightSweet")]))).toBeGreaterThanOrEqual(maillard(gen(intent, [f("fruity")])) - 0.5);
      });

      it("clean and balance stay near the no-flavor curve (total ±15 s, dose ±0.03)", () => {
        for (const id of ["clean", "balance"]) {
          const g = gen(intent, [f(id)]);
          expect(Math.abs(g.totalTime - none.totalTime), `${id} total`).toBeLessThanOrEqual(15);
          // medium/dark: the drop moves in 0.2 °C level steps with crack (KAF-17), worth ~0.05 of ratio
          expect(Math.abs(g.doseRatio - none.doseRatio), `${id} dose`).toBeLessThanOrEqual(style === "light" ? 0.03 : 0.05);
        }
      });

      it("moves monotonically with flavor weight", () => {
        const ws = [0.25, 0.5, 1];
        const fr = ws.map((w) => gen(intent, [f("fruity", w)]));
        const bo = ws.map((w) => gen(intent, [f("body", w)]));
        for (let i = 1; i < ws.length; i++) {
          expect(maillard(fr[i]), "fruity Maillard").toBeLessThanOrEqual(maillard(fr[i - 1]) + 0.5);
          expect(fr[i].devTime, "fruity dev").toBeLessThanOrEqual(fr[i - 1].devTime + 0.5);
          expect(maillard(bo[i]), "body Maillard").toBeGreaterThanOrEqual(maillard(bo[i - 1]) - 0.5);
          if (free(bo[i])) expect(bo[i].devTime, "body dev").toBeGreaterThanOrEqual(bo[i - 1].devTime - 0.5);
        }
      });

      it("a fruity + body split lies between the two singles (±3 s)", () => {
        const fr = gen(intent, [f("fruity")]);
        const bo = gen(intent, [f("body")]);
        const mix = gen(intent, [f("fruity", 0.5), f("body", 0.5)]);
        for (const pick of [maillard, (g: GeneratedRoast) => g.devTime]) {
          expect(pick(mix)).toBeGreaterThanOrEqual(Math.min(pick(fr), pick(bo)) - S);
          expect(pick(mix)).toBeLessThanOrEqual(Math.max(pick(fr), pick(bo)) + S);
        }
      });

      it("keeps the declining-RoR invariants for every flavor and pair", () => {
        const ids = ["floral", "fruity", "bright", "juicy", "lightSweet", "winey", "clean", "balance", "body", "deepSweet"];
        const sets: Flavors[] = ids.map((id) => [f(id)]);
        sets.push([f("floral", 0.5), f("body", 0.5)], [f("juicy", 0.5), f("deepSweet", 0.5)], [f("fruity", 0.5), f("bright", 0.5)]);
        for (const flavors of sets) {
          const g = gen(intent, flavors);
          let prev: number | null = null;
          for (let t = 45; t <= g.totalTime - 2; t += 2) {
            const r = rorAt(g, t);
            if (prev != null) {
              expect(Math.abs(r - prev), `${flavors.map((x) => x.id)} jump @${t}`).toBeLessThanOrEqual(1.0);
              if (t >= 60) expect(r - prev, `${flavors.map((x) => x.id)} rise @${t}`).toBeLessThanOrEqual(0.3);
            }
            prev = r;
          }
        }
      });
    });
  }

  it("recommendFlavor: dark avoids volatile goals; light + volatile variety recommends them and avoids heavy ones", () => {
    const origin = originById("colombia-antioquia");
    for (const id of ["floral", "fruity", "bright"] as const) {
      expect(recommendFlavor(id, "washed", "dark", origin, varietyById("castillo")), `dark ${id}`).toBe("avoid");
    }
    const pink = varietyById("pink-bourbon");
    const lightRecs = (["floral", "fruity", "bright"] as const).map((id) => recommendFlavor(id, "washed", "light", origin, pink));
    expect(lightRecs.some((r) => r === "recommended")).toBe(true);
    for (const id of ["body", "deepSweet"] as const) {
      expect(recommendFlavor(id, "washed", "light", origin, pink), `light ${id}`).toBe("avoid");
    }
  });
});
