import { beforeEach, describe, expect, it } from "vitest";
import { defaultIntent, generateProfile } from "./generate";
import {
  daysSinceRoast,
  intentFromSaved,
  mergeResave,
  priorEntry,
  storeRoastRecord,
  newSavedId,
  savedFromGenerated,
  loadLibrary,
  removeProfile,
  roastDateFor,
  saveLibrary,
  upsertProfile,
  type SavedProfile,
} from "../../shared/lib/storage";

const KEY = "kaffe.library.v1";

function installStorage(opts: { throwOnSet?: boolean } = {}) {
  const data = new Map<string, string>();
  const stub = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => {
      if (opts.throwOnSet) throw new Error("quota");
      data.set(k, String(v));
    },
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
  (globalThis as { localStorage?: unknown }).localStorage = stub;
  return data;
}

function profile(id: string, extra: Partial<SavedProfile> = {}): SavedProfile {
  return {
    id,
    name: `Roast_${id}`,
    favorite: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    kproText: "garbage, not a kpro file",
    intent: defaultIntent(),
    curveName: `Curve ${id}`,
    ...extra,
  };
}

describe("library storage", () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = installStorage();
  });

  it("starts empty", () => {
    expect(loadLibrary()).toEqual([]);
  });

  it("saves new profiles at the front and updates in place by id", () => {
    upsertProfile(profile("a"));
    upsertProfile(profile("b"));
    expect(loadLibrary().map((p) => p.id)).toEqual(["b", "a"]);
    const next = upsertProfile(profile("a", { curveName: "Renamed" }));
    expect(next.map((p) => p.id)).toEqual(["b", "a"]);
    expect(loadLibrary()[1].curveName).toBe("Renamed");
  });

  it("renames and favorites through saveLibrary round trip", () => {
    upsertProfile(profile("a"));
    const items = loadLibrary().map((p) => ({ ...p, curveName: "Sweet", favorite: true }));
    saveLibrary(items);
    expect(loadLibrary()[0]).toMatchObject({ curveName: "Sweet", favorite: true });
  });

  it("stores roast date and notes", () => {
    upsertProfile(profile("a", { roastedOn: "2026-02-03", notes: "nutty, long finish" }));
    expect(loadLibrary()[0]).toMatchObject({ roastedOn: "2026-02-03", notes: "nutty, long finish" });
  });

  it("deletes by id and leaves the others", () => {
    upsertProfile(profile("a"));
    upsertProfile(profile("b"));
    expect(removeProfile("a").map((p) => p.id)).toEqual(["b"]);
    expect(loadLibrary().map((p) => p.id)).toEqual(["b"]);
    expect(removeProfile("missing")).toHaveLength(1);
  });

  it("exports a JSON string that parses back to the same library", () => {
    upsertProfile(profile("a", { notes: "x" }));
    const raw = data.get(KEY)!;
    const parsed = JSON.parse(raw) as SavedProfile[];
    expect(parsed).toEqual(loadLibrary());
    expect(parsed[0].intent.originId).toBe(defaultIntent().originId);
  });

  it("treats corrupt, non-array or missing data as an empty library", () => {
    data.set(KEY, "{not json");
    expect(loadLibrary()).toEqual([]);
    data.set(KEY, JSON.stringify({ id: "a" }));
    expect(loadLibrary()).toEqual([]);
    data.delete(KEY);
    expect(loadLibrary()).toEqual([]);
  });

  it("returns an empty library when localStorage is unavailable", () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(loadLibrary()).toEqual([]);
  });

  it("propagates a quota error on save (callers decide)", () => {
    installStorage({ throwOnSet: true });
    expect(() => saveLibrary([profile("a")])).toThrow("quota");
  });
});

describe("intentFromSaved", () => {
  it("fills missing origin, variety and flavors from defaults and survives an unparsable kpro", () => {
    const item = profile("a", { intent: { ...defaultIntent(), originId: "", varietyId: "", flavors: undefined as never } });
    const intent = intentFromSaved(item);
    expect(intent.originId).toBe(defaultIntent().originId);
    expect(intent.varietyId).toBe(defaultIntent().varietyId);
    expect(intent.flavors).toEqual([]);
  });
});

describe("savedFromGenerated", () => {
  it("wraps a generated roast, keeps or mints an id, and restores its anchors", () => {
    const gen = generateProfile(defaultIntent());
    const saved = savedFromGenerated(gen.kproText, defaultIntent(), gen.curveName, gen.profile);
    expect(saved).toMatchObject({ name: gen.profile.name, favorite: false, curveName: gen.curveName });
    expect(saved.id).toBe(saved.id.toLowerCase());
    expect(newSavedId()).not.toBe(newSavedId());
    expect(savedFromGenerated(gen.kproText, defaultIntent(), gen.curveName, gen.profile, "fixed").id).toBe("fixed");
    expect(intentFromSaved(saved).manualAnchors?.length).toBeGreaterThanOrEqual(3);
  });
});

describe("roast dates", () => {
  const now = new Date(2026, 5, 15, 13, 0);
  it("counts whole days and rejects bad input", () => {
    expect(daysSinceRoast("2026-06-10", now)).toBe(5);
    expect(daysSinceRoast("2026-06-15", now)).toBe(0);
    expect(daysSinceRoast("2026-06-20", now)).toBeUndefined();
    expect(daysSinceRoast("junk", now)).toBeUndefined();
    expect(daysSinceRoast(undefined, now)).toBeUndefined();
  });
  it("roastDateFor inverts daysSinceRoast", () => {
    expect(roastDateFor(5, now)).toBe("2026-06-10");
    expect(roastDateFor(-3, now)).toBe("2026-06-15");
    expect(daysSinceRoast(roastDateFor(12, now), now)).toBe(12);
  });
});

describe("re-saving from Studio (mergeResave)", () => {
  beforeEach(() => installStorage());

  it("keeps notes, roast date, favorite, colours, measured, lot and batch across save, edit, re-save", () => {
    const g = generateProfile(defaultIntent());
    const first = savedFromGenerated(g.kproText, defaultIntent(), g.curveName, g.profile);
    upsertProfile(first);
    // The user edits the entry in the Library.
    const edited: SavedProfile = {
      ...first,
      favorite: true,
      notes: "Bright, a bit grassy",
      roastedOn: "2026-01-05",
      colors: [{ id: "c1", scale: "agtron-ground", value: 62, measuredOn: "2026-01-06" }],
      measured: { fcS: 540, dropS: 640 },
      lotId: "lot-1",
      batchG: 120,
    };
    upsertProfile(edited);
    // Studio regenerates and re-saves the same id.
    const fresh = savedFromGenerated(g.kproText, defaultIntent(), g.curveName, g.profile, first.id);
    upsertProfile(mergeResave(fresh, loadLibrary().find((p) => p.id === first.id)));
    const back = loadLibrary().find((p) => p.id === first.id)!;
    expect(back.favorite).toBe(true);
    expect(back.notes).toBe("Bright, a bit grassy");
    expect(back.roastedOn).toBe("2026-01-05");
    expect(back.createdAt).toBe(first.createdAt);
    expect(back.lotId).toBe("lot-1");
    expect(back.batchG).toBe(120);
    expect(back.colors?.length).toBe(1);
    expect(back.kproText).toBe(fresh.kproText);
  });

  it("saving a plan after its unsaved roast keeps that one entry, with the user's name and notes", () => {
    const g = generateProfile(defaultIntent());
    const entry = { kproText: g.kproText, curveName: g.curveName, intent: defaultIntent() };
    const record = { at: "2026-01-05T10:00:00.000Z" } as Parameters<typeof storeRoastRecord>[1];
    const { items, id } = storeRoastRecord([], record, { entry }, "Roast");
    const roasted: SavedProfile = { ...items[0]!, name: "Mine", curveName: "Mine", notes: "n", favorite: true };

    const prior = priorEntry([roasted], undefined, g.kproText);
    const saved = mergeResave(savedFromGenerated(g.kproText, defaultIntent(), g.curveName, g.profile), prior);

    expect(saved).toMatchObject({ id, name: "Mine", curveName: "Mine", notes: "n", favorite: true, createdAt: record.at });
    expect(saved.roasts).toEqual([record]);
  });

  it("does not join a changed curve, or an entry that was never roasted", () => {
    const g = generateProfile(defaultIntent());
    const unroasted = savedFromGenerated(g.kproText, defaultIntent(), g.curveName, g.profile);
    expect(priorEntry([unroasted], undefined, g.kproText)).toBeUndefined();
    expect(priorEntry([{ ...unroasted, roasts: [{} as never] }], undefined, `${g.kproText}\nchanged:1`)).toBeUndefined();
  });

  it("returns the fresh entry when nothing was saved before", () => {
    const g = generateProfile(defaultIntent());
    const fresh = savedFromGenerated(g.kproText, defaultIntent(), g.curveName, g.profile);
    expect(mergeResave(fresh, undefined)).toBe(fresh);
  });
});
