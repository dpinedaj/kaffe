import { beforeEach, describe, expect, it } from "vitest";
import { defaultIntent } from "./generate";
import { loadLibrary, upsertProfile, type SavedProfile } from "../../shared/lib/storage";
import { colorCalibrationCsv, colorCalibrationRows, makeReading, sanitizeReadings } from "../../shared/lib/roastColor";
import { cuppingsCsv, loadCuppings, ratingSum, sanitizeCupping, saveCuppings, type CuppingEntry } from "./cupping";
import { deductBatch, intentFromLot, loadLots, sanitizeLot, saveLots, type GreenLot } from "./green";
import { buildBundle, mergeById, parseBundle } from "./libraryBundle";

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  };
});

function roast(id: string, extra: Partial<SavedProfile> = {}): SavedProfile {
  return {
    id,
    name: `R_${id}`,
    favorite: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    kproText: "x",
    intent: defaultIntent(),
    curveName: `Curve ${id}`,
    roastedOn: "2026-02-01",
    notes: "keep me",
    ...extra,
  };
}

describe("colour readings", () => {
  it("migrates legacy entries without losing or adding data", () => {
    const legacy = roast("a");
    data.set("kaffe.library.v1", JSON.stringify([legacy]));
    expect(loadLibrary()).toEqual([legacy]);
    expect("colors" in loadLibrary()[0]).toBe(false);
  });

  it("stores several readings per roast and round-trips", () => {
    const a = makeReading("agtron-ground", 78.04, "2026-02-05", " light ")!;
    const b = makeReading("agtron-whole", 88, "2026-02-05")!;
    expect(a).toMatchObject({ value: 78, note: "light" });
    upsertProfile(roast("a", { colors: [a, b], measured: { fcTempC: 196, dropTempC: 210 } }));
    const back = loadLibrary()[0];
    expect(back.colors).toEqual([a, b]);
    expect(back.notes).toBe("keep me");
    expect(back.measured).toEqual({ fcTempC: 196, dropTempC: 210 });
  });

  it("drops invalid readings but keeps the rest", () => {
    const ok = makeReading("agtron-ground", 70, "2026-02-05")!;
    const junk = [ok, { id: "x", scale: "bogus", value: 5, measuredOn: "2026-01-01" }, { ...ok, id: "y", value: 999 }, null];
    data.set("kaffe.library.v1", JSON.stringify([roast("a", { colors: junk as never })]));
    expect(loadLibrary()[0].colors).toEqual([ok]);
    expect(sanitizeReadings("nope")).toEqual([]);
    expect(makeReading("agtron-ground", -1, "2026-02-05")).toBeNull();
  });

  it("builds calibration rows with profile, level and measured crack/drop", () => {
    const r = makeReading("agtron-ground", 76, "2026-02-05")!;
    const lib = [roast("a", { colors: [r], measured: { fcTempC: 196 } }), roast("b")];
    const rows = colorCalibrationRows(lib);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ roastId: "a", profile: "Curve a", level: defaultIntent().level, fcTempC: 196, dropTempC: null, value: 76 });
    expect(colorCalibrationCsv(lib).split("\n")[1]).toContain("agtron-ground,76");
  });
});

describe("green coffee", () => {
  const lot: GreenLot = { id: "l1", name: "Guji", originId: "ethiopia", varietyId: "heirloom", process: "natural", altitudeM: 2000, boughtG: 1000, leftG: 1000, densityGL: 720, moisture: 10.5 };

  it("round-trips through storage and rejects junk", () => {
    saveLots([lot]);
    expect(loadLots()).toEqual([lot]);
    expect(sanitizeLot({ id: 1 })).toBeNull();
    expect(sanitizeLot({ id: "a", name: "n", process: "weird", leftG: -5 })).toEqual({ id: "a", name: "n", originId: "", varietyId: "", process: "washed" });
  });

  it("deducts a batch without going below zero", () => {
    expect(deductBatch([lot], "l1", 120)[0].leftG).toBe(880);
    expect(deductBatch([{ ...lot, leftG: 50 }], "l1", 120)[0].leftG).toBe(0);
    expect(deductBatch([lot], "l1", 0)).toEqual([lot]);
    expect(deductBatch([lot], "other", 100)[0].leftG).toBe(1000);
  });

  it("prefills the Studio intent", () => {
    const i = intentFromLot(lot, defaultIntent());
    expect(i).toMatchObject({ originId: "ethiopia", varietyId: "heirloom", process: "natural", altitudeM: 2000, moisture: 10.5, densityGL: 720, autoDensity: false });
  });
});

describe("cupping", () => {
  const entry: CuppingEntry = {
    id: "c1",
    roastId: "a",
    cuppedOn: "2026-02-10",
    kind: "affective",
    ratings: { fragrance: 7, aroma: 7, flavor: 8, aftertaste: 6, acidity: 8, sweetness: 7, mouthfeel: 6, overall: 7 },
    nonUniform: 1,
    defective: 0,
    note: "bright, \"jammy\"",
  };

  it("stores, sums and exports CSV with escaping", () => {
    saveCuppings([entry]);
    expect(loadCuppings()).toEqual([entry]);
    expect(ratingSum(entry)).toBe(56);
    const csv = cuppingsCsv([entry], () => "Curve, a");
    expect(csv.split("\n")[0]).toContain("roast_id,roast,cupped_on,form,fragrance");
    expect(csv).toContain('"Curve, a"');
    expect(csv).toContain('"bright, ""jammy"""');
  });

  it("clamps to the form's range and ignores bad entries", () => {
    expect(sanitizeCupping({ ...entry, ratings: { flavor: 10, aroma: 0, acidity: 5 } })?.ratings).toEqual({ acidity: 5 });
    const d = sanitizeCupping({ id: "d", roastId: "a", cuppedOn: "2026-02-10", kind: "descriptive", ratings: { flavor: 15, aroma: 0, overall: 3 }, descriptors: ["fruity", "bogus"] });
    expect(d?.ratings).toEqual({ flavor: 15, aroma: 0 });
    expect(d?.descriptors).toEqual(["fruity"]);
    expect(sanitizeCupping({ id: "d", roastId: "a", cuppedOn: "x", kind: "descriptive" })).toBeNull();
  });
});

describe("library bundle", () => {
  it("round-trips roasts, lots and cuppings", () => {
    const r = roast("a", { colors: [makeReading("agtron-whole", 80, "2026-02-05")!] });
    const lot: GreenLot = { id: "l1", name: "x", originId: "ethiopia", varietyId: "", process: "washed" };
    const c: CuppingEntry = { id: "c", roastId: "a", cuppedOn: "2026-02-10", kind: "descriptive", ratings: { flavor: 9 } };
    const parsed = parseBundle(JSON.stringify(buildBundle([r], [lot], [c])));
    expect(parsed).toEqual({ library: [r], green: [lot], cuppings: [c] });
  });

  it("still reads the old bare-array export and rejects other files", () => {
    const r = roast("a");
    expect(parseBundle(JSON.stringify([r])).library).toEqual([r]);
    expect(() => parseBundle(JSON.stringify({ hello: 1 }))).toThrow();
    expect(() => parseBundle("not json")).toThrow();
  });

  it("merges by id, imported wins, nothing local is lost", () => {
    const merged = mergeById([{ id: "a", v: 1 }, { id: "b", v: 1 }], [{ id: "a", v: 2 }, { id: "c", v: 2 }]);
    expect(merged.map((x) => `${x.id}${x.v}`).sort()).toEqual(["a2", "b1", "c2"]);
  });
});
