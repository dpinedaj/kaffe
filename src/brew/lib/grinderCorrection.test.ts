import { beforeEach, describe, expect, it, vi } from "vitest";
import { BREW_METHODS, type Grind } from "./brewCatalogue";
import { coffeeCalibration, biasedSetting, nextDial } from "./dialIn";
import {
  GRINDERS,
  adoptCoffeeOffset,
  correctionFor,
  correctionFromOffset,
  formatSetting,
  grinderById,
  loadCorrection,
  notchFor,
  nudgeCorrection,
  parseSetting,
  resolveGrindSetting,
  saveCorrection,
  snapSetting,
  stepGrindSetting,
  type Correction,
  type SettingKind,
} from "./grinders";
import { loadJournal, recordBrew, saveJournal, type JournalEntry } from "./journal";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const GRINDS: Grind[] = ["fine", "medium", "coarse"];
const show = (id: string, method: Parameters<typeof resolveGrindSetting>[1], correction?: Correction) => {
  const s = resolveGrindSetting(id, method, "medium", { correction });
  return s && formatSetting(s.at, s.grinder.kind, s.grinder);
};
/** Offsets as version 1.9.0 stored them. */
const save190 = (offsets: Record<string, number>) => store.set("kaffe.grinderOffset.v1", JSON.stringify(offsets));

describe("one notch of correction is one notch on screen", () => {
  it("holds for every mill, brewer and grind word in the catalogue, past the chart too", () => {
    const kinds = new Set<SettingKind>();
    const bad: string[] = [];
    for (const g of GRINDERS) {
      const notch = notchFor(g.kind);
      for (const { id: method } of BREW_METHODS) {
        for (const grind of GRINDS) {
          const base = resolveGrindSetting(g.id, method, grind);
          if (!base) continue;
          kinds.add(g.kind);
          let last = base;
          // Far enough to leave every chart range.
          const far = Math.ceil((base.hi - base.lo) / notch) + 3;
          for (let n = 1; n <= far; n++) {
            const next = resolveGrindSetting(g.id, method, grind, { correction: { d: n * notch } })!;
            const label = (s: typeof next) => formatSetting(s.at, g.kind, g);
            const step = snapSetting(next.at, g.kind) - snapSetting(last.at, g.kind);
            if (step !== notch || label(next) === label(last)) bad.push(`${g.id} ${method} ${grind} +${n}`);
            last = next;
          }
          if (last.at <= base.hi) bad.push(`${g.id} ${method} ${grind} stayed inside the chart`);
          const finer = resolveGrindSetting(g.id, method, grind, { correction: { d: -notch } })!;
          const from = snapSetting(base.at, g.kind);
          if (from - finer.at !== Math.min(notch, from - (g.minSafe ?? 0))) bad.push(`${g.id} ${method} ${grind} -1`);
          const floor = resolveGrindSetting(g.id, method, grind, { correction: { d: -100000 } })!;
          if (floor.at !== (g.minSafe ?? 0)) bad.push(`${g.id} ${method} ${grind} floor`);
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect([...kinds].sort()).toEqual(["clicks", "dial", "dotted", "letters", "niche", "rotation", "ticks"]);
  });

  it("nudges from what is shown, also off the burr-safe stop", () => {
    const id = "timemore-c3s-pro";
    let c: Correction = { d: -40 };
    const at = () => resolveGrindSetting(id, "v60", "medium", { correction: c })!;
    expect(at().at).toBe(6);
    expect(nudgeCorrection(at(), c, -1)).toEqual(c);
    c = nudgeCorrection(at(), c, 1);
    expect(at().at).toBe(7);
  });

  it("keeps the number that worked, on this brewer and as the same difference on another", () => {
    const here = resolveGrindSetting("comandante-c40", "v60", "medium")!;
    saveCorrection("comandante-c40", correctionFor(here, 31));
    expect(show("comandante-c40", "v60", loadCorrection("comandante-c40"))).toBe("31");
    const chemex = resolveGrindSetting("comandante-c40", "chemex", "medium")!;
    expect(resolveGrindSetting("comandante-c40", "chemex", "medium", { correction: loadCorrection("comandante-c40") })!.at).toBe(Math.round(chemex.at) + 7);
    expect(loadCorrection("timemore-c2")).toEqual({ d: 0 });
  });

  it("reads a typed number in each mill's notation", () => {
    for (const g of GRINDERS) {
      const s = resolveGrindSetting(g.id, "v60", "medium");
      if (s) expect(parseSetting(formatSetting(s.at, g.kind, g), g), g.id).toBe(snapSetting(s.at, g.kind));
    }
    expect(parseSetting("24,5", grinderById("flair-royal")!)).toBe(24.5);
    expect(parseSetting("abc", grinderById("flair-royal")!)).toBeUndefined();
    expect(parseSetting("2.5", grinderById("1zpresso-j")!)).toBeUndefined();
  });
});

describe("starting numbers", () => {
  it("sit inside the published ranges of the evidence table", () => {
    const want: Record<string, [string, number, number]> = {
      "comandante-c40": ["24", 21, 24],
      "timemore-c3s-pro": ["15", 15, 17],
      "timemore-c2": ["15", 13, 16],
      "1zpresso-zp6": ["4.0", 3, 5],
      "1zpresso-zp6-special": ["4.5", 4, 5],
      "kingrinder-k6": ["82", 80, 100],
      "wacaco-exagrind": ["32", 29, 42],
      "baratza-encore-esp": ["24", 23, 25],
      "fellow-ode-brew-grinder-gen-2": ["4", 4, 5],
      "1zpresso-j": ["2.0.9", 0, 999],
    };
    for (const [id, [label, lo, hi]] of Object.entries(want)) {
      expect(show(id, "v60"), id).toBe(label);
      expect(Number.parseFloat(label)).toBeGreaterThanOrEqual(lo);
      expect(Number.parseFloat(label)).toBeLessThanOrEqual(hi);
    }
    // Only the pour-over band moved.
    expect(show("comandante-c40", "chemex")).toBe("26");
    expect(show("1zpresso-zp6", "chemex")).toBe("4.1");
    expect(resolveGrindSetting("1zpresso-zp6", "v60", "medium")!.hi).toBe(40);
  });
});

describe("corrections saved by 1.9.0", () => {
  /** Medium V60 as 1.9.0 printed it: chart position 0.58 plus 0.07 per step, not corrected. */
  const old190 = (id: string, steps: number) => {
    const g = grinderById(id)!;
    const { lo, hi } = g.bands.v60!;
    return formatSetting(Math.max(g.minSafe ?? 0, lo + (0.58 + steps * 0.07) * (hi - lo)), g.kind, g);
  };

  it("show the same medium V60 number, after save and load too", () => {
    for (const steps of [3, 1, -2]) {
      for (const id of ["comandante-c40", "timemore-c2", "baratza-encore-esp", "timemore-c3s-pro", "niche-zero", "1zpresso-j"]) {
        save190({ [id]: steps });
        store.delete("kaffe.grinderCorrection.v2");
        expect(show(id, "v60", loadCorrection(id)), `${id} ${steps}`).toBe(old190(id, steps));
        saveCorrection(id, loadCorrection(id));
        store.delete("kaffe.grinderOffset.v1");
        expect(show(id, "v60", loadCorrection(id)), `${id} ${steps} reloaded`).toBe(old190(id, steps));
      }
    }
  });

  it("move a wrong-unit mill from the corrected start, toward the published numbers", () => {
    save190({ "1zpresso-zp6": 3 });
    expect(show("1zpresso-zp6", "v60", loadCorrection("1zpresso-zp6"))).toBe("4.5");
    save190({ "1zpresso-zp6": -2 });
    expect(show("1zpresso-zp6", "v60", loadCorrection("1zpresso-zp6"))).toBe("3.6");
  });

  it("step one click from the carried number on every brewer", () => {
    save190({ "comandante-c40": 3 });
    const c = loadCorrection("comandante-c40");
    const v60 = resolveGrindSetting("comandante-c40", "v60", "medium", { correction: c })!;
    const next = nudgeCorrection(v60, c, 1);
    for (const method of ["v60", "chemex"] as const) {
      const a = resolveGrindSetting("comandante-c40", method, "medium", { correction: c })!;
      const b = resolveGrindSetting("comandante-c40", method, "medium", { correction: next })!;
      expect(b.at - Math.round(a.at)).toBe(1);
    }
  });

  it("come from a saved coffee only when the mill has none, and stay gone after Use Kaffe's number", () => {
    adoptCoffeeOffset("timemore-c3s-pro", 3);
    expect(show("timemore-c3s-pro", "v60", loadCorrection("timemore-c3s-pro"))).toBe(old190("timemore-c3s-pro", 3));
    adoptCoffeeOffset("timemore-c3s-pro", -3);
    expect(show("timemore-c3s-pro", "v60", loadCorrection("timemore-c3s-pro"))).toBe(old190("timemore-c3s-pro", 3));
    saveCorrection("timemore-c3s-pro", { d: 0 });
    adoptCoffeeOffset("timemore-c3s-pro", 2);
    expect(loadCorrection("timemore-c3s-pro").d).toBe(0);

    save190({ "niche-zero": 1 });
    adoptCoffeeOffset("niche-zero", -3);
    expect(loadCorrection("niche-zero")).toEqual(correctionFromOffset("niche-zero", 1));
    adoptCoffeeOffset("comandante-c40", 0);
    expect(loadCorrection("comandante-c40")).toEqual({ d: 0 });
  });
});

const entry = (grinderId: string, setting: number, modelAt: number, balance: "balanced" | "sour" = "balanced"): JournalEntry => ({
  at: "2026-12-01T08:00:00Z",
  lot: "coffee:a",
  method: "v60",
  recipe: "V60",
  doseG: 15,
  waterG: 250,
  ratio: 16.7,
  grind: "medium",
  grinderId,
  setting,
  modelAt,
  taste: { balance, strength: "right" },
});

describe("the journal from 1.9.0", () => {
  it("keeps the setting a balanced cup taught, although the start moved", () => {
    for (const [id, setting, modelAt, label] of [
      ["comandante-c40", 23, 20.8, "23"],
      ["1zpresso-zp6", 3, 2.85, "3.0"],
    ] as const) {
      store.set("kaffe.journal.v1", JSON.stringify([entry(id, setting, modelAt)]));
      saveJournal(loadJournal());
      const rows = loadJournal();
      const cal = coffeeCalibration(rows, id)!;
      const v = biasedSetting(resolveGrindSetting(id, "v60", "medium")!, cal.grindBias!);
      expect(formatSetting(v, grinderById(id)!.kind), id).toBe(label);
      // Read twice, counted once.
      expect(loadJournal()[0].setting).toBe(rows[0].setting);
    }
  });

  it("keeps it too when the person had an offset", () => {
    save190({ "comandante-c40": 3 });
    store.set("kaffe.journal.v1", JSON.stringify([entry("comandante-c40", 23, 22.9)]));
    const cal = coffeeCalibration(loadJournal(), "comandante-c40")!;
    const yours = resolveGrindSetting("comandante-c40", "v60", "medium", { correction: loadCorrection("comandante-c40") })!;
    expect(biasedSetting(yours, cal.grindBias!)).toBe(23);
  });

  it("does not rescale a brew recorded now", () => {
    recordBrew(entry("1zpresso-zp6", 40, 40), []);
    expect(loadJournal()[0]).toMatchObject({ setting: 40, modelAt: 40, grindModel: 2 });
  });
});

describe("correction and tasted cups together", () => {
  it("one press moves the number to turn to by one, with a lesson in force", () => {
    const id = "comandante-c40";
    saveCorrection(id, { d: 0 });
    const yours = resolveGrindSetting(id, "v60", "medium", { correction: { d: 0 } })!;
    recordBrew(entry(id, yours.at, yours.at, "sour"), []);
    const cal = coffeeCalibration(loadJournal(), id)!;
    const turn = (d: number) => biasedSetting(resolveGrindSetting(id, "v60", "medium", { correction: { d } })!, cal.grindBias!);
    expect(turn(0)).toBeLessThan(yours.at);
    expect(turn(1)).toBe(turn(0) + 1);
  });

  it("suggests past the top of the chart", () => {
    const id = "comandante-c40";
    recordBrew({ ...entry(id, 30, 24), taste: { balance: "bitter", strength: "right" } }, []);
    expect(nextDial(loadJournal())!.grind.toValue).toBeGreaterThan(30);
    const s = resolveGrindSetting(id, "v60", "medium", { correction: { d: 6 } })!;
    expect(Number(stepGrindSetting(s, -1)!.to)).toBeGreaterThan(30);
  });
});
