import { beforeEach, describe, expect, it } from "vitest";
import type { TasteEntry } from "../../shared/lib/tasteLog";
import {
  loadCoffees,
  lastTasteFor,
  lotOf,
  mergeCoffees,
  normalizeCoffee,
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
