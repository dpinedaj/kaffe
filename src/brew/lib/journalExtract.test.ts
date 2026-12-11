import { beforeEach, describe, expect, it } from "vitest";
import { loadJournal, mergeJournal, recordBrew, recordExtract, recordTaste, type JournalEntry } from "./journal";

beforeEach(() => {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
});

const AT = "2026-12-10T08:00:00.000Z";
const brew = (over: Partial<JournalEntry> = {}): JournalEntry => ({
  at: AT,
  lot: "coffee:a",
  method: "v60",
  recipe: "V60",
  doseG: 15,
  waterG: 240,
  ratio: 16,
  grind: "medium",
  ...over,
});
const extract = { tds: 1.38, ey: 20.1, unit: "tds" as const, reading: 1.38 };
const taste = { balance: "balanced" as const, strength: "right" as const };

describe("journal extract", () => {
  it("attaches a reading to the brew that finished at that time", () => {
    recordBrew(brew());
    const items = recordExtract("coffee:a", AT, extract);
    expect(items).toHaveLength(1);
    expect(items[0].extract).toEqual(extract);
    expect(loadJournal()[0].extract).toEqual(extract);
  });
  it("taste and reading land on one entry, whichever comes first", () => {
    recordBrew(brew());
    recordTaste("coffee:a", taste, brew(), new Date(Date.parse(AT) + 60_000));
    const items = recordExtract("coffee:a", AT, extract);
    expect(items).toHaveLength(1);
    expect(items[0].taste).toEqual(taste);
    expect(items[0].extract).toEqual(extract);
    // other order, fresh journal
    localStorage.clear();
    recordBrew(brew());
    recordExtract("coffee:a", AT, extract);
    const both = recordTaste("coffee:a", taste, brew(), new Date(Date.parse(AT) + 60_000));
    expect(both).toHaveLength(1);
    expect(both[0].extract).toEqual(extract);
    expect(both[0].taste).toEqual(taste);
  });
  it("writes nothing when there is no such brew", () => {
    recordBrew(brew());
    expect(recordExtract("coffee:a", "2026-12-10T09:00:00.000Z", extract)[0].extract).toBeUndefined();
    expect(recordExtract("coffee:b", AT, extract)[0].extract).toBeUndefined();
  });
  it("survives a reload and an import, and old entries still load", () => {
    const withExtract = brew({ extract: { ...extract, unit: "brix", reading: 1.55 } });
    const { items, added } = mergeJournal([], [withExtract, brew({ at: "2026-12-09T08:00:00.000Z" }), { junk: 1 }]);
    expect(added).toBe(2);
    expect(items.find((e) => e.at === AT)?.extract).toEqual({ ...extract, unit: "brix", reading: 1.55 });
    expect(items.find((e) => e.at !== AT)?.extract).toBeUndefined();
    const round = mergeJournal([], JSON.parse(JSON.stringify(items)));
    expect(round.items.find((e) => e.at === AT)?.extract?.ey).toBe(20.1);
  });
  it("drops a reading that is not numbers", () => {
    const { items } = mergeJournal([], [brew({ extract: { tds: "x", ey: 20 } as never })]);
    expect(items[0].extract).toBeUndefined();
  });
});
