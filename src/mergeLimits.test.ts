import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberExtract, type ExtractHistoryItem } from "./brew/lib/extract";
import { loadJournal, recordBrew, type JournalEntry } from "./brew/lib/journal";
import { saveSession, type ListenSession } from "./roast/lib/crackListen/session";
import { applyBackup, buildBackup, type BackupFile } from "./shared/lib/backup";
import { EXTRACT_HISTORY_LIMIT, JOURNAL_PER_COFFEE, MAX_SESSIONS, TASTE_LOG_LIMIT } from "./shared/lib/storage";
import { saveTaste, type TasteEntry } from "./shared/lib/tasteLog";

/** A merge keeps each list's own limit, so the next save drops the oldest entry and not the merged ones. */

function device() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

/** Time number `n`: a higher `n` is later. */
const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString();
const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);

interface Case {
  name: string;
  key: string;
  max: number;
  /** Entries each device holds before the merge. */
  each: number;
  time: "at" | "startedAt";
  note: string;
  make: (n: number) => object;
  save: (item: object) => unknown;
  counted?: "tasteLog" | "journal";
}

const CASES: Case[] = [
  {
    name: "taste notes",
    key: "kaffe.taste.v1",
    max: TASTE_LOG_LIMIT,
    each: 100,
    time: "at",
    note: "backup.trimmedTasteLog",
    make: (n) => ({ at: at(n), lot: "a", method: "v60", balance: "balanced", strength: "right" }),
    save: (x) => saveTaste(x as TasteEntry),
    counted: "tasteLog",
  },
  {
    name: "extraction readings",
    key: "kaffe.extract.v1",
    max: EXTRACT_HISTORY_LIMIT,
    each: 20,
    time: "at",
    note: "backup.trimmedExtract",
    make: (n) => ({ at: at(n), method: "v60", tds: 1.3, ey: 20 }),
    save: (x) => rememberExtract(x as ExtractHistoryItem),
  },
  {
    name: "journal of one coffee",
    key: "kaffe.journal.v1",
    max: JOURNAL_PER_COFFEE,
    each: 15,
    time: "at",
    note: "backup.trimmedJournal",
    make: (n) => ({ at: at(n), lot: "a", method: "v60", recipe: "", doseG: 15, waterG: 250, ratio: 16.7, grind: "medium" }),
    save: (x) => recordBrew(x as JournalEntry, loadJournal()),
    counted: "journal",
  },
  {
    name: "listening sessions",
    key: "kaffe.listenSessions",
    max: MAX_SESSIONS,
    each: 25,
    time: "startedAt",
    note: "backup.trimmedSessions",
    make: (n) => ({ id: `s${n}`, startedAt: at(n), alerts: [], marks: [], trace: [], detector: "1" }),
    save: (x) => saveSession(x as ListenSession),
  },
];

describe.each(CASES)("merge keeps the limit of $name", (c) => {
  let a: ReturnType<typeof device>;
  beforeEach(() => {
    a = device();
    vi.stubGlobal("localStorage", a);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A file from a device holding entries `ns`, stored newest first as the app does. */
  const file = (ns: number[]): BackupFile => {
    const d = device();
    d.setItem(c.key, JSON.stringify([...ns].reverse().map(c.make)));
    return buildBackup(d);
  };
  const stored = () => (JSON.parse(a.getItem(c.key)!) as Record<string, string>[]).map((x) => x[c.time]);
  const newest = (last: number) => range(last - c.max + 1, c.max).reverse().map(at);

  it("keeps the newest of both devices through a merge and one more save", async () => {
    const older = range(0, c.each);
    const newer = range(c.each, c.each);
    a.setItem(c.key, JSON.stringify([...older].reverse().map(c.make)));

    const report = await applyBackup(a, file(newer), "merge");
    expect(stored()).toEqual(newest(2 * c.each - 1));
    expect(report.changed).toBe(true);
    expect(report.trimmedLists).toEqual([{ note: c.note, max: c.max }]);
    if (c.counted) expect(report.added[c.counted]).toBe(c.each);

    c.save(c.make(2 * c.each));
    expect(stored()).toEqual(newest(2 * c.each));
  });

  it("adds nothing when the same or an older file is merged again", async () => {
    const older = range(0, c.each);
    const newer = range(c.each, c.each);
    a.setItem(c.key, JSON.stringify([...older].reverse().map(c.make)));
    await applyBackup(a, file(newer), "merge");
    c.save(c.make(2 * c.each));
    const before = a.getItem(c.key);

    for (const again of [file(newer), file(older)]) {
      const report = await applyBackup(a, again, "merge");
      expect(report.changed).toBe(false);
      if (c.counted) expect(report.added[c.counted]).toBe(0);
      expect(a.getItem(c.key)).toBe(before);
    }
  });

  it("counts only the entries that stay", async () => {
    a.setItem(c.key, JSON.stringify(range(c.each, c.each).reverse().map(c.make)));
    const report = await applyBackup(a, file(range(0, c.each)), "merge");
    if (c.counted) expect(report.added[c.counted]).toBe(c.max - c.each);
    expect(stored()).toEqual(newest(2 * c.each - 1));
  });
});

describe("journal limit", () => {
  it("is per coffee, so another coffee's brews are all kept", async () => {
    const brews = (lot: string, ns: number[]) => ns.map((n) => ({ ...CASES[2].make(n), lot }));
    const a = device();
    const b = device();
    a.setItem("kaffe.journal.v1", JSON.stringify(brews("a", range(0, 15))));
    b.setItem("kaffe.journal.v1", JSON.stringify(brews("b", range(15, 15))));
    const report = await applyBackup(a, buildBackup(b), "merge");
    expect(report.added.journal).toBe(15);
    expect(report.trimmedLists).toEqual([]);
    expect(JSON.parse(a.getItem("kaffe.journal.v1")!)).toHaveLength(30);
  });
});
