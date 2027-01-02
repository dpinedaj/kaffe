import { applyBackup, buildBackup, parseBackup, serializeBackup } from "../../shared/lib/backup";
import { beforeEach, describe, expect, it } from "vitest";
import type { TasteEntry } from "../../shared/lib/tasteLog";
import {
  addCoffeeFromRoast,
  findSameCoffee,
  loadCoffees,
  lastTasteFor,
  lotOf,
  mergeCoffees,
  normalizeCoffee,
  roastedAtFor,
  removeCoffee,
  setCoffeeArchived,
  upsertCoffee,
  type Coffee,
} from "./coffees";
import { importPackExtras, packExtras } from "./brewPack";
import { parseRecipeFile, serializePack } from "./brewRecipes";
import {
  JOURNAL_PER_COFFEE,
  dialSeries,
  loadJournal,
  mergeJournal,
  recordBrew,
  recordTaste,
  trimJournal,
  type JournalEntry,
} from "./journal";

function installStorage() {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

const coffee = (id: string, extra: Partial<Coffee> = {}): Coffee => ({
  id,
  name: `Bag ${id}`,
  bag: { roastStyle: "light", process: "washed", flavors: [], roastedOn: "2026-01-02" },
  createdAt: "2026-01-03T00:00:00.000Z",
  ...extra,
});

const taste = (lot: string, at: string, balance: TasteEntry["balance"] = "sour"): TasteEntry => ({
  at,
  lot,
  method: "v60",
  balance,
  strength: "right",
});

describe("coffees storage", () => {
  beforeEach(installStorage);

  it("saves, edits, archives and deletes; survives reload", () => {
    upsertCoffee(coffee("a"));
    upsertCoffee(coffee("b", { name: "Second" }));
    expect(loadCoffees().map((c) => c.id)).toEqual(["b", "a"]);
    upsertCoffee(coffee("a", { name: "Renamed", last: { method: "v60", technique: "x", grinderOffset: 2 } }));
    expect(loadCoffees().find((c) => c.id === "a")).toMatchObject({ name: "Renamed", last: { technique: "x", grinderOffset: 2 } });
    setCoffeeArchived("a", true);
    expect(loadCoffees().find((c) => c.id === "a")?.archived).toBe(true);
    setCoffeeArchived("a", false);
    expect(loadCoffees().find((c) => c.id === "a")?.archived).toBeUndefined();
    removeCoffee("b");
    expect(loadCoffees().map((c) => c.id)).toEqual(["a"]);
  });

  it("drops junk rows and cleans a bag", () => {
    localStorage.setItem("kaffe.coffees.v1", JSON.stringify([{ id: "x", bag: { roastStyle: "nope", flavors: ["zzz"] } }, { nope: 1 }, null]));
    const [c] = loadCoffees();
    expect(c.bag).toMatchObject({ roastStyle: "medium", process: "washed", flavors: [] });
    expect(loadCoffees()).toHaveLength(1);
  });

  it("merges imports by id", () => {
    const { items, added } = mergeCoffees([coffee("a")], [coffee("a"), coffee("c"), { bad: true }]);
    expect(added).toBe(1);
    expect(items.map((c) => c.id)).toEqual(["c", "a"]);
  });
});

describe("last cup lookup", () => {
  it("returns the newest taste for the lot only", () => {
    const lot = lotOf("a");
    const items = [
      taste(lot, "2026-02-01T10:00:00Z", "sour"),
      taste(lot, "2026-02-03T10:00:00Z", "bitter"),
      taste("coffee:other", "2026-02-05T10:00:00Z"),
    ];
    expect(lastTasteFor(lot, items)?.balance).toBe("bitter");
  });
  it("returns undefined with no tastes", () => {
    expect(lastTasteFor(lotOf("a"), [taste("coffee:other", "2026-02-05T10:00:00Z")])).toBeUndefined();
  });
});

const entry = (lot: string, at: string, extra: Partial<JournalEntry> = {}): JournalEntry => ({
  at,
  lot,
  method: "v60",
  recipe: "Standard",
  doseG: 15,
  waterG: 250,
  ratio: 16.7,
  grind: "medium-fine",
  ...extra,
});

describe("export / import pack", () => {
  beforeEach(installStorage);
  it("round-trips coffees and journal through the pack file", () => {
    upsertCoffee(coffee("a"));
    recordBrew(entry("coffee:a", "2026-01-01T00:00:00.000Z"));
    const text = serializePack([], packExtras());
    expect(parseRecipeFile(text)).toEqual([]);
    (globalThis as { localStorage: Storage }).localStorage.clear();
    expect(importPackExtras(text)).toEqual({ coffees: 1, journal: 1 });
    expect(loadCoffees()).toHaveLength(1);
    expect(loadJournal()).toHaveLength(1);
    expect(importPackExtras(text)).toEqual({ coffees: 0, journal: 0 });
  });
  it("keeps a coffee's Everyday / Tuned choice through the pack file and drops junk", () => {
    upsertCoffee(coffee("a", { techniqueMode: "everyday" }));
    upsertCoffee(coffee("b"));
    const text = serializePack([], packExtras());
    (globalThis as { localStorage: Storage }).localStorage.clear();
    importPackExtras(text);
    const byId = Object.fromEntries(loadCoffees().map((c) => [c.id, c]));
    expect(byId.a.techniqueMode).toBe("everyday");
    expect(byId.b.techniqueMode).toBeUndefined();
    expect(normalizeCoffee({ ...coffee("z"), techniqueMode: "nope" })?.techniqueMode).toBeUndefined();
  });
});

describe("journal", () => {
  beforeEach(installStorage);

  it("keeps the newest 20 per coffee and leaves other coffees alone", () => {
    const rows: JournalEntry[] = [];
    for (let i = 0; i < 25; i++) rows.push(entry("coffee:a", new Date(2026, 0, 1 + i).toISOString()));
    for (let i = 0; i < 3; i++) rows.push(entry("coffee:b", new Date(2026, 1, 1 + i).toISOString()));
    const out = trimJournal(rows);
    expect(out.filter((e) => e.lot === "coffee:a")).toHaveLength(JOURNAL_PER_COFFEE);
    expect(out.filter((e) => e.lot === "coffee:b")).toHaveLength(3);
    const a = out.filter((e) => e.lot === "coffee:a");
    expect(a[0].at).toBe(new Date(2026, 0, 25).toISOString());
    expect(a[a.length - 1].at).toBe(new Date(2026, 0, 6).toISOString());
  });

  it("persists through record and reload, trimming as it goes", () => {
    for (let i = 0; i < 22; i++) recordBrew(entry("coffee:a", new Date(2026, 0, 1 + i).toISOString()));
    expect(loadJournal()).toHaveLength(20);
  });

  it("a taste joins a fresh untasted brew, else records a new entry", () => {
    const at = new Date("2026-03-01T10:00:00Z");
    recordBrew(entry("coffee:a", at.toISOString()));
    const soon = new Date(at.getTime() + 20 * 60_000);
    const t = { balance: "sour" as const, strength: "right" as const, stars: 3 };
    let items = recordTaste("coffee:a", t, entry("coffee:a", ""), soon);
    expect(items).toHaveLength(1);
    expect(items[0].taste).toEqual(t);
    // already tasted: a second taste is a new entry
    items = recordTaste("coffee:a", { balance: "bitter", strength: "weak" }, entry("coffee:a", ""), soon);
    expect(items).toHaveLength(2);
    // too late: new entry
    items = recordTaste("coffee:b", t, entry("coffee:b", ""), new Date(at.getTime() + 5 * 3_600_000));
    expect(items.filter((e) => e.lot === "coffee:b")).toHaveLength(1);
  });

  it("merges an import without duplicates", () => {
    const a = entry("coffee:a", "2026-01-01T00:00:00.000Z");
    const { items, added } = mergeJournal([a], [a, entry("coffee:a", "2026-01-02T00:00:00.000Z"), { junk: 1 }]);
    expect(added).toBe(1);
    expect(items).toHaveLength(2);
  });

  it("dial series uses dial settings only when one grinder has them throughout", () => {
    const newest = [
      entry("coffee:a", "2026-01-03T00:00:00Z", { setting: 20, grinderId: "g" }),
      entry("coffee:a", "2026-01-02T00:00:00Z", { setting: 24, grinderId: "g", taste: { balance: "bitter", strength: "right" } }),
    ];
    const s = dialSeries(newest);
    expect(s.grindUnit).toBe("setting");
    expect(s.points.map((p) => p.grind)).toEqual([24, 20]);
    expect(s.points[0].balance).toBe("bitter");
    const mixed = dialSeries([entry("coffee:a", "2026-01-03T00:00:00Z"), newest[1]]);
    expect(mixed.grindUnit).toBe("step");
    expect(mixed.points[0].grind).toBe(2);
  });
});

describe("addCoffeeFromRoast", () => {
  const input = {
    roastId: "r1",
    name: "Guji lot",
    roastedAt: "2026-03-05T12:00:00",
    originId: "ethiopia",
    varietyId: "heirloom",
    process: "natural" as const,
    altitudeM: 2000,
    roastStyle: "light" as const,
  };

  it("maps a roast onto the bag", () => {
    const { items, coffee, existed } = addCoffeeFromRoast(input, []);
    expect(existed).toBe(false);
    expect(items[0]).toBe(coffee);
    expect(coffee.fromRoast).toBe("r1");
    expect(coffee.name).toBe("Guji lot");
    expect(coffee.bag).toMatchObject({
      originId: "ethiopia",
      varietyId: "heirloom",
      process: "natural",
      farmAltitudeM: 2000,
      roastStyle: "light",
      roastedOn: "2026-03-05",
    });
  });

  it("is idempotent by roastId and only fills empty fields", () => {
    const first = addCoffeeFromRoast(input, []);
    const again = addCoffeeFromRoast({ ...input, name: "Other" }, first.items);
    expect(again.existed).toBe(true);
    expect(again.items).toHaveLength(1);
    expect(again.coffee.id).toBe(first.coffee.id);
    expect(again.coffee.name).toBe("Guji lot");
    const blank: Coffee = { ...first.coffee, name: "", bag: { ...first.coffee.bag, roastedOn: undefined } };
    const filled = addCoffeeFromRoast(input, [blank]);
    expect(filled.coffee.name).toBe("Guji lot");
    expect(filled.coffee.bag.roastedOn).toBe("2026-03-05");
    expect(filled.items).toHaveLength(1);
  });

  it("keeps fromRoast through normalize and merge; old coffees load unchanged", () => {
    const { coffee } = addCoffeeFromRoast(input, []);
    const round = normalizeCoffee(JSON.parse(JSON.stringify(coffee)));
    expect(round?.fromRoast).toBe("r1");
    expect(mergeCoffees([], [coffee]).items[0].fromRoast).toBe("r1");
    const old = normalizeCoffee({ id: "x", name: "Old", bag: { roastStyle: "dark", process: "washed", flavors: [] }, createdAt: "2026-01-01T00:00:00Z" });
    expect(old).not.toBeNull();
    expect(old && "fromRoast" in old).toBe(false);
  });
});

describe("findSameCoffee", () => {
  const bag = { roastStyle: "light" as const, process: "natural" as const, flavors: [], originId: "ethiopia", roastedOn: "2026-03-05" };
  const c: Coffee = { id: "a", name: "Guji", bag, createdAt: "2026-03-06T00:00:00.000Z" };
  it("matches the same name and bag, ignoring case", () => {
    expect(findSameCoffee([c], " guji ", { ...bag })).toBe(c);
  });
  it("does not match a different name, bag field or archived coffee", () => {
    expect(findSameCoffee([c], "Other", bag)).toBeUndefined();
    expect(findSameCoffee([c], "Guji", { ...bag, process: "washed" })).toBeUndefined();
    expect(findSameCoffee([c], "Guji", { ...bag, roastedOn: "2026-03-06" })).toBeUndefined();
    expect(findSameCoffee([{ ...c, archived: true }], "Guji", bag)).toBeUndefined();
  });
});

describe("roastedAtFor", () => {
  const now = new Date("2026-05-01T09:00:00Z");
  it("prefers the roast day, then the newest record, then today", () => {
    const roasts = [{ at: "2026-03-01T08:00:00Z" }, { at: "2026-04-10T08:00:00Z" }, { at: "2026-02-01T08:00:00Z" }];
    expect(roastedAtFor({ roastedOn: "2026-03-05", roasts }, now)).toBe("2026-03-05T12:00:00");
    expect(roastedAtFor({ roasts }, now)).toBe("2026-04-10T08:00:00Z");
    expect(roastedAtFor({}, now)).toBe(now.toISOString());
    expect(roastedAtFor({ roastedOn: "soon", roasts: [] }, now)).toBe(now.toISOString());
  });
  it("lands on the same calendar day when added as a coffee", () => {
    const { coffee } = addCoffeeFromRoast({ roastId: "x", name: "n", roastedAt: roastedAtFor({ roastedOn: "2026-03-05" }) }, []);
    expect(coffee.bag.roastedOn).toBe("2026-03-05");
  });
});

describe("a coffee's kept grinder offset", () => {
  const coffee = {
    id: "c1",
    name: "A",
    bag: { roastStyle: "medium", process: "washed", flavors: [] },
    createdAt: "2026-12-01T00:00:00Z",
    last: { method: "v60", grinderId: "kingrinder-k6", otherOffsets: { "comandante-c40": 3 } },
  };
  const memory = (init: Record<string, string>) => {
    const m = new Map(Object.entries(init));
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };

  it("survives a backup file, replaced or merged", async () => {
    const file = serializeBackup(buildBackup(memory({ "kaffe.coffees.v1": JSON.stringify([coffee]) })));
    const parsed = parseBackup(file);
    if (!parsed.ok) throw new Error(parsed.error);
    for (const mode of ["replace", "merge"] as const) {
      const target = memory({});
      await applyBackup(target, parsed.backup, mode);
      const [stored] = JSON.parse(target.getItem("kaffe.coffees.v1")!);
      expect(normalizeCoffee(stored)?.last, mode).toEqual(coffee.last);
    }
  });
});
