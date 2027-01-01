/**
 * Two devices, edited through the app's own save functions (no hand-written `updatedAt`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBackup, buildBackup, parseBackup, serializeBackup } from "./shared/lib/backup";
import { loadLibrary, saveLibrary, upsertProfile, withRoastRecord, type SavedProfile } from "./shared/lib/storage";
import { loadCoffees, setCoffeeArchived, upsertCoffee, type Coffee } from "./brew/lib/coffees";
import { loadLots, saveLots, upsertLot } from "./roast/lib/green";
import { loadCuppings, saveCuppings } from "./roast/lib/cupping";
import { loadJournal, recordBrew, recordExtract, recordTaste, type JournalEntry, type JournalExtract, type JournalTaste } from "./brew/lib/journal";

type Device = Map<string, string>;
let disk: Device = new Map();
const storage = {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => void disk.set(k, String(v)),
  removeItem: (k: string) => void disk.delete(k),
};

beforeEach(() => {
  disk = new Map();
  vi.stubGlobal("localStorage", storage);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const later = () => vi.advanceTimersByTime(60_000);
const send = () => serializeBackup(buildBackup(storage));
async function merge(file: string) {
  const parsed = parseBackup(file);
  if (!parsed.ok) throw new Error(parsed.error);
  return applyBackup(storage, parsed.backup, "merge");
}

const coffee: Coffee = { id: "c1", name: "Shared bag", bag: { roastStyle: "light", process: "washed", flavors: [] }, createdAt: "2026-11-01T00:00:00Z" };
const plan = { id: "p1", name: "PLAN", curveName: "Plan", favorite: false, createdAt: "2026-11-01T00:00:00Z", kproText: "profile_short_name:X", intent: {} } as unknown as SavedProfile;
const roast = { id: "r1", at: "2026-11-02T08:00:00Z", fcS: 300 };
const patchPlan = (partial: Partial<SavedProfile>) => saveLibrary(loadLibrary().map((p) => ({ ...p, ...partial })));

/** Device A holds one of each; B is a copy made by merging A's file into an empty device. */
async function twoDevices() {
  upsertCoffee(coffee);
  upsertProfile({ ...plan, roasts: [roast] });
  saveLots(upsertLot([], { id: "g1", name: "Huila", originId: "", varietyId: "", process: "washed", leftG: 500 }));
  saveCuppings([{ id: "k1", roastId: "p1", cuppedOn: "2026-11-05", kind: "affective", ratings: { flavor: 6 } }]);
  const A = disk;
  const file = send();
  const B: Device = new Map();
  disk = B;
  await merge(file);
  later();
  return { A, B };
}

describe("edits travel between devices", () => {
  it("creating or re-saving unchanged items writes no edit time", async () => {
    await twoDevices();
    upsertCoffee(loadCoffees()[0]);
    upsertProfile(loadLibrary()[0]);
    for (const item of [loadCoffees()[0], loadLibrary()[0], loadLots()[0], loadCuppings()[0]]) expect(item.updatedAt).toBeUndefined();
  });

  it("a rename, archive, lot and cupping edited on B reach A, and merging again changes nothing", async () => {
    const { A, B } = await twoDevices();
    disk = B;
    setCoffeeArchived("c1", true);
    patchPlan({ curveName: "Renamed", favorite: true, notes: "sweet", development: "right" });
    saveLots(loadLots().map((l) => ({ ...l, leftG: 400 })));
    saveCuppings(loadCuppings().map((c) => ({ ...c, note: "better" })));
    const file = send();
    disk = A;
    const report = await merge(file);
    expect(loadCoffees()[0].archived).toBe(true);
    expect(loadLibrary()[0]).toMatchObject({ curveName: "Renamed", favorite: true, notes: "sweet", development: "right" });
    expect(loadLots()[0].leftG).toBe(400);
    expect(loadCuppings()[0].note).toBe("better");
    expect(report.updated).toMatchObject({ coffees: 1, library: 1, green: 1, cupping: 1 });
    expect(Object.values(report.added).every((n) => n === 0)).toBe(true);

    const once = new Map(disk);
    const again = await merge(file);
    expect(disk).toEqual(once);
    expect(Object.values(again.updated).every((n) => n === 0)).toBe(true);
  });

  it("the later of two edits wins, whichever device merges", async () => {
    const { A, B } = await twoDevices();
    patchPlan({ curveName: "B first" }); // disk is B
    later();
    disk = A;
    patchPlan({ curveName: "A later" });
    const fromA = send();
    const fromB = ((disk = B), send());
    await merge(fromA);
    expect(loadLibrary()[0].curveName).toBe("A later");
    disk = A;
    await merge(fromB);
    expect(loadLibrary()[0].curveName).toBe("A later");
  });

  it("a roast recorded after a rename elsewhere does not undo the rename", async () => {
    const { A, B } = await twoDevices();
    disk = A;
    patchPlan({ curveName: "Renamed" });
    later();
    disk = B;
    upsertProfile(withRoastRecord(loadLibrary()[0], { id: "r2", at: new Date().toISOString() }));
    const file = send();
    disk = A;
    await merge(file);
    expect(loadLibrary()[0].curveName).toBe("Renamed");
    expect(loadLibrary()[0].roasts?.map((r) => r.id)).toEqual(["r1", "r2"]);
  });

  it("a save from a stale copy in memory keeps the edit time", async () => {
    await twoDevices();
    const stale = loadCoffees()[0];
    upsertCoffee({ ...stale, name: "New" });
    const at = loadCoffees()[0].updatedAt;
    later();
    upsertCoffee({ ...stale, name: "New" });
    expect(at).toBeDefined();
    expect(loadCoffees()[0].updatedAt).toBe(at);
  });

  it("keeps a log imported on the other device for the same roast", async () => {
    const { A, B } = await twoDevices();
    disk = B;
    upsertProfile(withRoastRecord(loadLibrary()[0], { ...roast, logName: "roast.klog", logFcS: 305 }));
    const file = send();
    disk = A;
    const report = await merge(file);
    expect(loadLibrary()[0].roasts).toEqual([{ ...roast, logName: "roast.klog", logFcS: 305 }]);
    expect(report.updated.library).toBe(1);
  });

  it("never writes a preference, even one this device does not have", async () => {
    const prefs = { "kaffe.timer.sound": "0", "kaffe.scale.autostart": "on", "kaffe.grinder": "c40", "kaffe.voice.v1": '{"en":"x"}', "kaffe.brew.water": "soft" };
    for (const [k, v] of Object.entries(prefs)) storage.setItem(k, v);
    upsertCoffee(coffee);
    const file = send();
    disk = new Map();
    await merge(file);
    expect([...disk.keys()]).toEqual(["kaffe.coffees.v1"]);
  });

  it("reports items that differ with no edit time, and plans that passed 20 roasts", async () => {
    const roasts = (from: number) => Array.from({ length: 15 }, (_, i) => ({ id: `r${from + i}`, at: new Date(Date.UTC(2026, 0, from + i)).toISOString() }));
    storage.setItem("kaffe.coffees.v1", JSON.stringify([{ ...coffee, name: "From 1.8.2" }]));
    upsertProfile({ ...plan, roasts: roasts(16) });
    const file = send();
    disk = new Map();
    upsertCoffee(coffee);
    upsertProfile({ ...plan, roasts: roasts(1) });
    const report = await merge(file);
    expect(loadCoffees()[0].name).toBe("Shared bag");
    expect(report.keptUndated).toMatchObject({ coffees: 1, library: 0 });
    expect(report.trimmedPlans).toHaveLength(1);
    expect(loadLibrary()[0].roasts).toHaveLength(20);
  });
});

describe("a taste or reading added to a brew both devices have", () => {
  const at = "2026-12-01T09:00:00.000Z";
  const brew: JournalEntry = { at, lot: "coffee:c1", method: "v60", recipe: "Brew", doseG: 15, waterG: 250, ratio: 16.7, grind: "medium", grindModel: 2 };
  const taste: JournalTaste = { balance: "balanced", strength: "right" };
  const extract: JournalExtract = { tds: 1.35, ey: 20, unit: "tds" };
  const addTaste = () => recordTaste(brew.lot, taste, brew);
  const addExtract = () => recordExtract(brew.lot, at, extract);
  const nothing = () => undefined;

  it.each([
    ["a taste only on B", nothing, addTaste, { taste }],
    ["a reading only on B", nothing, addExtract, { extract }],
    ["a taste on A and a reading on B", addTaste, addExtract, { taste, extract }],
  ])("%s reaches both", async (_, onA, onB, expected) => {
    recordBrew(brew);
    const A = disk;
    const B: Device = new Map(A);
    onA();
    const fromA = send();
    disk = B;
    onB();
    const fromB = send();

    for (const [device, file, gains] of [[A, fromB, true], [B, fromA, onA !== nothing]] as const) {
      disk = device;
      const report = await merge(file);
      const savedTimes = Object.fromEntries(Object.keys(expected).map((part) => [`${part}At`, expect.any(String)]));
      expect(loadJournal()).toEqual([{ ...brew, ...expected, ...savedTimes }]);
      expect(report.updated.journal).toBe(gains ? 1 : 0);
      expect(report.keptUndated.journal).toBe(0);
      const once = new Map(disk);
      const again = await merge(file);
      expect(disk).toEqual(once);
      expect(again.changed).toBe(false);
      expect(again.keptUndated.journal).toBe(0);
    }
  });

  it("two different readings with no save time keep this device's and say so", async () => {
    recordBrew({ ...brew, extract: { ...extract, tds: 1.4 } });
    const file = send();
    disk = new Map();
    recordBrew({ ...brew, extract });
    const report = await merge(file);
    expect(loadJournal()[0].extract).toEqual(extract);
    expect(report.keptUndated.journal).toBe(1);
    expect(report.updated.journal).toBe(0);
  });
});
