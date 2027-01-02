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
  startShift,
  stepGrindSetting,
  type Correction,
  type SettingKind,
} from "./grinders";
import { loadCoffees, offsetOf, offsetsFor, saveCoffees } from "./coffees";
import { V60_START_SHIFTS } from "./grinders.corrections";
import { loadJournal, recordBrew, recordTaste, saveJournal, type JournalEntry } from "./journal";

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

  it("show what 1.9.0 showed for every mill, brewer, grind word and offset, after save and reload too", () => {
    // 1.9.0's rule, written out: a share of the brewer's own range, 7% per step.
    const T = { fine: 0.3, "medium-fine": 0.45, medium: 0.58, "medium-coarse": 0.74, coarse: 0.9 } as const;
    const bad: string[] = [];
    let checked = 0;
    for (const g of GRINDERS) {
      if (g.id.startsWith("1zpresso-zp6")) continue;
      for (const steps of [-3, -2, -1, 0, 1, 2, 3]) {
        store.clear();
        if (steps) save190({ [g.id]: steps });
        const loaded = loadCorrection(g.id);
        saveCorrection(g.id, loaded);
        store.delete("kaffe.grinderOffset.v1");
        const reloaded = loadCorrection(g.id);
        if (!steps) store.clear();
        for (const { id: method } of BREW_METHODS) {
          for (const grind of Object.keys(T) as Grind[]) {
            const s = resolveGrindSetting(g.id, method, grind, { correction: loaded });
            if (!s) continue;
            // Nothing was stored for 0, so those get 1.10's corrected V60 starts.
            if (!steps && s.band === "v60" && g.id in V60_START_SHIFTS) continue;
            const { lo, hi } = g.bands[s.band]!;
            const t = Math.max(0.18, Math.min(0.94, T[grind] + steps * 0.07));
            const was = formatSetting(Math.max(g.minSafe ?? 0, lo + t * (hi - lo)), g.kind, g);
            const after = resolveGrindSetting(g.id, method, grind, { correction: reloaded })!;
            for (const now of [s, after]) {
              const label = formatSetting(now.at, g.kind, g);
              if (label !== was) bad.push(`${g.id} ${method} ${grind} ${steps}: ${was} -> ${label}`);
            }
            checked++;
          }
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(checked).toBeGreaterThan(10000);
  });

  it("move one notch on the brewer in use at the first press, then are a normal correction", () => {
    for (const g of GRINDERS) {
      if (g.id.startsWith("1zpresso-zp6")) continue;
      const notch = notchFor(g.kind);
      for (const { id: method } of BREW_METHODS) {
        for (const steps of [-3, 3]) {
          for (const dir of [-1, 1] as const) {
            save190({ [g.id]: steps });
            const old = loadCorrection(g.id);
            const before = resolveGrindSetting(g.id, method, "fine", { correction: old });
            if (!before) continue;
            const next = nudgeCorrection(before, old, dir);
            const shown = snapSetting(before.at, g.kind);
            const where = `${g.id} ${method} ${steps} ${dir}`;
            if (dir < 0 && shown <= (g.minSafe ?? 0)) {
              expect(next, where).toBe(old);
              continue;
            }
            expect(next.steps, where).toBeUndefined();
            expect(next.chart, where).toBeUndefined();
            const after = resolveGrindSetting(g.id, method, "fine", { correction: next })!;
            expect(snapSetting(after.at, g.kind), where).toBe(Math.max(g.minSafe ?? 0, shown + dir * notch));
          }
        }
      }
    }
  });

  it("show a typed number exactly, and come back with Restore after Kaffe's number", () => {
    save190({ "kingrinder-k6": -3 });
    const old = loadCorrection("kingrinder-k6");
    const at = (c: Correction) => show("kingrinder-k6", "espresso", c);
    const s = resolveGrindSetting("kingrinder-k6", "espresso", "medium", { correction: old })!;
    expect(at(correctionFor(s, 22))).toBe("22");
    saveCorrection("kingrinder-k6", { d: 0 });
    expect(at(loadCorrection("kingrinder-k6"))).toBe(at({ d: 0 }));
    saveCorrection("kingrinder-k6", old);
    expect(at(loadCorrection("kingrinder-k6"))).toBe(at(old));
  });

  it("are not written to the mill from a coffee when another coffee of that mill stores 0", () => {
    const shown = adoptCoffeeOffset("comandante-c40", 3, true);
    expect(show("comandante-c40", "v60", shown)).toBe("23");
    expect(store.has("kaffe.grinderCorrection.v2")).toBe(false);
    expect(adoptCoffeeOffset("comandante-c40", 0, true)).toEqual({ d: 0 });
  });

  it("keep a correction made in 1.10 as it was", () => {
    store.set("kaffe.grinderCorrection.v2", JSON.stringify({ "timemore-c2": { d: 2, chart: true } }));
    save190({ "timemore-c2": -3 });
    expect(loadCorrection("timemore-c2")).toEqual({ d: 2, chart: true });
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

  const bags = (id: string, offset: number | undefined, otherStoresZero = false) => {
    const bag = { roastStyle: "medium", process: "washed", flavors: [] };
    const last = (grinderOffset?: number) => ({ method: "v60", grinderId: id, grinderOffset });
    const other = otherStoresZero ? [{ id: "b", name: "B", bag, createdAt: "", last: last(0) }] : [];
    store.set("kaffe.coffees.v1", JSON.stringify([{ id: "a", name: "A", bag, createdAt: "", last: last(offset) }, ...other]));
  };
  /** The card for bag A: the mill's correction, then what the cups taught. */
  const card = (id: string, offset: number | undefined, otherStoresZero = false) => {
    const correction = adoptCoffeeOffset(id, offset, otherStoresZero);
    const base = resolveGrindSetting(id, "v60", "medium", { correction })!;
    const at = biasedSetting(base, coffeeCalibration(loadJournal(), id)?.grindBias ?? 0);
    return { base, correction, at };
  };
  /** A medium V60 as 1.9.0 counted it: 7% of the range per step, from the chart. */
  const at190 = (id: string, steps: number) => {
    const s = resolveGrindSetting(id, "v60", "medium", { correction: { d: 0, steps } })!;
    const modelAt = steps ? s.at : s.at - startShift(id, "v60");
    return { modelAt, setting: snapSetting(modelAt, s.grinder.kind) };
  };
  const MILLS = ["comandante-c40", "timemore-c2", "baratza-encore-esp"];

  it("keeps it when only the coffee had the offset, and one press moves one notch from it", () => {
    for (const id of MILLS) {
      for (const n of [-3, -2, -1, 1, 2, 3]) {
        for (const otherStoresZero of [false, true]) {
          store.clear();
          bags(id, n, otherStoresZero);
          const old = at190(id, n);
          store.set("kaffe.journal.v1", JSON.stringify([entry(id, old.setting, old.modelAt)]));
          const { base, correction, at } = card(id, n, otherStoresZero);
          // 1.9.0's own sum, which can differ from `setting` when the card sat on a half notch.
          const kind = base.grinder.kind;
          const shown = snapSetting(old.modelAt + snapSetting(old.setting - old.modelAt, kind), kind);
          expect(at, `${id} ${n}`).toBe(shown);
          const notch = notchFor(base.grinder.kind);
          for (const dir of [-1, 1] as const) {
            // The buttons step from the card's number before the cups; the bias stays on top of it.
            saveCorrection(id, nudgeCorrection(base, correction, dir));
            expect(card(id, n, otherStoresZero).at, `${id} ${n} ${dir}`).toBe(shown + dir * notch);
          }
        }
      }
    }
  });

  it("still teaches the same setting to a coffee with offset 0 or none", () => {
    for (const id of MILLS) {
      for (const offset of [0, undefined]) {
        store.clear();
        bags(id, offset);
        const old = at190(id, 0);
        store.set("kaffe.journal.v1", JSON.stringify([entry(id, old.setting, old.modelAt)]));
        expect(card(id, offset).at, id).toBe(old.setting);
      }
    }
  });

  it("reads a brew recorded now the same after 1.9.0 saved it, wherever the old offset is", () => {
    for (const id of MILLS) {
      for (const where of ["mill", "coffee", "nowhere"]) {
        for (const grindModel of [1, 2] as const) {
          store.clear();
          const offset = where === "nowhere" ? undefined : 2;
          if (where === "mill") save190({ [id]: 2 });
          bags(id, offset);
          const { base, at } = card(id, offset);
          const brew = entry(id, at, base.at);
          // 2: written by 1.10.0, with the start shift in `modelAt`. 1: recorded now, then stripped by 1.9.0.
          if (grindModel === 2) store.set("kaffe.journal.v1", JSON.stringify([{ ...brew, grindModel }]));
          else {
            recordBrew(brew, []);
            const [saved] = loadJournal();
            delete saved.grindModel;
            store.set("kaffe.journal.v1", JSON.stringify([saved]));
          }
          expect(card(id, offset).at, `${id} ${where} ${grindModel}`).toBe(at);
        }
      }
    }
  });

  it("does not rescale a brew recorded now", () => {
    recordBrew(entry("1zpresso-zp6", 40, 40), []);
    // modelAt is stored without the start shift (11 ticks).
    expect(loadJournal()[0]).toMatchObject({ setting: 40, modelAt: 29, grindModel: 1 });
  });

  /** Bag A after a brew on the K6, as the app saves it, with an older bag left alone. */
  const brewElsewhere = () => {
    const [a, ...rest] = loadCoffees();
    saveCoffees([{ ...a, last: { method: "v60", grinderId: "kingrinder-k6", ...offsetsFor(a.last, "kingrinder-k6") } }, ...rest]);
  };
  /** What the grinder picker shows for bag A. */
  const pick = (id: string) => {
    const [a, ...rest] = loadCoffees();
    return card(id, offsetOf(a.last, id), rest.some((o) => offsetOf(o.last, id) === 0));
  };

  it("keeps it after a brew on another grinder, with and without a cup", () => {
    for (const id of MILLS) {
      for (const n of [-3, -2, -1, 1, 2, 3]) {
        for (const otherStoresZero of [false, true]) {
          for (const cup of ["1.9", "now", "none"]) {
            if (cup === "none" && !otherStoresZero) continue;
            store.clear();
            bags(id, n, otherStoresZero);
            const old = at190(id, n);
            const now = card(id, n, otherStoresZero).base;
            const rated =
              cup === "1.9"
                ? entry(id, old.setting, old.modelAt)
                : { ...entry(id, snapSetting(now.at, now.grinder.kind), now.at), grindModel: 1 };
            if (cup !== "none") store.set("kaffe.journal.v1", JSON.stringify([rated]));
            const before = pick(id).at;
            const k6 = show("kingrinder-k6", "v60", loadCorrection("kingrinder-k6"));
            brewElsewhere();
            const what = `${id} ${n} ${cup} ${otherStoresZero}`;
            expect(show("kingrinder-k6", "v60", pick("kingrinder-k6").correction), what).toBe(k6);
            expect(pick(id).at, what).toBe(before);
            // Bag B stores 0 and is not moved.
            if (otherStoresZero) expect(card(id, 0).correction, what).toEqual({ d: 0 });
          }
        }
      }
    }
  });

  it("keeps the offset over reloads and later brews, and drops no grinder's", () => {
    bags("comandante-c40", 3);
    brewElsewhere();
    brewElsewhere();
    expect(loadCoffees()[0].last).toEqual({ method: "v60", grinderId: "kingrinder-k6", otherOffsets: { "comandante-c40": 3 } });
    const last = loadCoffees()[0].last!;
    expect({ grinderId: "comandante-c40", ...offsetsFor(last, "comandante-c40") }).toEqual({ grinderId: "comandante-c40", grinderOffset: 3 });
    expect(offsetOf(last, "timemore-c2")).toBeUndefined();
  });
});

/** The journal as 1.9.0 loads and saves it: known fields only, its own notch (the ZP6 counted whole numbers). */
function save190Journal() {
  const known = ["at", "lot", "method", "recipe", "doseG", "waterG", "ratio", "grind", "setting", "settingLabel", "grinderId", "grinderName", "taste", "modelAt"];
  const rows = JSON.parse(store.get("kaffe.journal.v1")!) as Record<string, unknown>[];
  const out = rows.map((r) => {
    const e = Object.fromEntries(Object.entries(r).filter(([k]) => known.includes(k)));
    const kind = grinderById(e.grinderId as string)!.kind;
    e.setting = snapSetting(e.setting as number, kind === "ticks" ? "clicks" : kind);
    e.modelAt = Math.round((e.modelAt as number) * 100) / 100;
    return e;
  });
  store.set("kaffe.journal.v1", JSON.stringify(out));
}

describe("a brew recorded now, saved again by 1.9.0", () => {
  const mills = ["comandante-c40", "timemore-c2", "baratza-encore-esp", "1zpresso-zp6", "1zpresso-zp6-special"];
  const suggested = (id: string) => {
    const cal = coffeeCalibration(loadJournal(), id)!;
    const yours = resolveGrindSetting(id, "v60", "medium", { correction: loadCorrection(id) })!;
    return biasedSetting(yours, cal.grindBias!);
  };

  for (const offset of [0, 3]) {
    it(`keeps setting, label and suggestion, old offset ${offset}`, () => {
      for (const id of mills) {
        store.clear();
        if (offset) save190({ [id]: offset });
        const yours = resolveGrindSetting(id, "v60", "medium", { correction: loadCorrection(id) })!;
        const at = snapSetting(yours.at, yours.grinder.kind);
        recordBrew({ ...entry(id, at, yours.at), settingLabel: yours.label }, []);
        const before = suggested(id);
        // The ZP6's own number is a half tick (39.5), where a balanced cup already suggests one tick up.
        if (id !== "1zpresso-zp6") expect(before, id).toBe(at);
        save190Journal();
        expect(loadJournal()[0], id).toMatchObject({ setting: at, settingLabel: yours.label });
        expect(suggested(id), id).toBe(before);
        saveJournal(loadJournal());
        save190Journal();
        expect(suggested(id), id).toBe(before);
      }
    });
  }

  it("does the same for a cup recorded from the taste sheet", () => {
    const id = "1zpresso-zp6";
    recordTaste("coffee:a", { balance: "balanced", strength: "right" }, { ...entry(id, 44, 40), settingLabel: "4.4 · 3.0–5.0" }, new Date(), []);
    save190Journal();
    expect(loadJournal()[0]).toMatchObject({ setting: 44, modelAt: 29 });
    expect(suggested(id)).toBe(44);
  });

  it("still reads a brew 1.10 marked 2", () => {
    for (const [id, at, kaffe] of [["comandante-c40", 25, 24], ["1zpresso-zp6", 44, 40]] as const) {
      store.set("kaffe.journal.v1", JSON.stringify([{ ...entry(id, at, kaffe), grindModel: 2 }]));
      expect(suggested(id), id).toBe(at);
    }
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
