import { beforeEach, describe, expect, it } from "vitest";
import { applyBackup, parseBackup } from "../../shared/lib/backup";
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

describe("merging two devices' tastes and readings", () => {
  const KEY = "kaffe.journal.v1";
  const min = (n: number) => new Date(Date.parse(AT) + n * 60_000);
  const reading = (n: number) => ({ tds: n, ey: 20, unit: "tds" as const, reading: n });
  /** Run a save on a device that holds `items`, through the app's own journal storage. */
  const on = (items: JournalEntry[], save: (items: JournalEntry[]) => JournalEntry[]) => {
    localStorage.clear();
    return save(items);
  };
  async function merge(into: JournalEntry[], from: JournalEntry[]) {
    localStorage.clear();
    localStorage.setItem(KEY, JSON.stringify(into));
    const file = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: { [KEY]: from } }));
    if (!file.ok) throw new Error(file.error);
    const report = await applyBackup(localStorage, file.backup, "merge");
    return { items: loadJournal(), report };
  }
  /** Both directions end equal, and a second merge changes nothing. */
  async function sync(a: JournalEntry[], b: JournalEntry[]) {
    const ab = await merge(b, a);
    const ba = await merge(a, b);
    expect(ab.items).toEqual(ba.items);
    const again = await merge(ba.items, b);
    expect(again.items).toEqual(ba.items);
    expect(again.report.changed).toBe(false);
    expect(ba.report.keptUndated.journal).toBe(0);
    return ba.items[0];
  }
  const shared = () => on([brew()], (i) => recordExtract("coffee:a", AT, reading(1.3), i, min(5)));

  it("takes a reading corrected on the other device", async () => {
    const a = shared();
    const b = on(a, (i) => recordExtract("coffee:a", AT, reading(1.5), i, min(10)));
    expect((await sync(a, b)).extract).toEqual(reading(1.5));
  });

  it("keeps the correction and a taste added later on the other device", async () => {
    const start = shared();
    const b = on(start, (i) => recordExtract("coffee:a", AT, reading(1.5), i, min(10)));
    const a = on(start, (i) => recordTaste("coffee:a", taste, brew(), min(20), i));
    const end = await sync(a, b);
    expect(end.extract).toEqual(reading(1.5));
    expect(end.taste).toEqual(taste);
  });

  it("counts a correction as later even when this clock runs behind", () => {
    const b = on(shared(), (i) => recordExtract("coffee:a", AT, reading(1.5), i, min(1)));
    expect(Date.parse(b[0].extractAt!)).toBeGreaterThan(min(5).getTime());
  });

  it("lets a timed reading and taste beat a 1.8.2 entry without times", async () => {
    const old = [brew({ extract: reading(1.3), taste })];
    const bitter = { balance: "bitter" as const, strength: "strong" as const };
    const timed = [brew({ extract: reading(1.5), extractAt: min(10).toISOString(), taste: bitter, tasteAt: min(10).toISOString() })];
    const end = await sync(old, timed);
    expect(end.extract).toEqual(reading(1.5));
    expect(end.taste).toEqual(bitter);
  });

  it("keeps this device's copy and counts it when neither side has a time", async () => {
    const { items, report } = await merge([brew({ extract: reading(1.3) })], [brew({ extract: reading(1.5) })]);
    expect(items[0].extract).toEqual(reading(1.3));
    expect(report.keptUndated.journal).toBe(1);
  });
});
