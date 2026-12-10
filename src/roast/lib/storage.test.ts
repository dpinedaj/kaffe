import { beforeEach, describe, expect, it } from "vitest";
import { defaultIntent, generateProfile } from "./generate";
import {
  daysSinceRoast,
  intentFromSaved,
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
