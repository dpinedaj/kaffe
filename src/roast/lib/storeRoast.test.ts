import { describe, expect, it } from "vitest";
import { defaultIntent, generateProfile } from "./generate";
import { hasCurve, storeRoastRecord, type RoastRecord, type SavedProfile } from "../../shared/lib/storage";

const record = (id: string): RoastRecord => ({ id, at: `2026-05-01T08:00:0${id}.000Z`, endS: 600 });
const plan = generateProfile(defaultIntent()).kproText;
const stamped = (time: string) => plan.replace(/^profile_modified:.*$/m, `profile_modified:${time}`);
const intent = { ...defaultIntent(), originId: "kenya", process: "natural" as const };
const entry = { kproText: stamped("01/05/2026 08:00:00"), curveName: "Kenya light", intent };
const store = (items: SavedProfile[], id: string, from: Parameters<typeof storeRoastRecord>[2]) =>
  storeRoastRecord(items, record(id), from, "Tueste");

describe("storeRoastRecord", () => {
  it("keeps the plan's curve, name and bean on a new entry", () => {
    const { items, id } = store([], "1", { entry });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id, curveName: "Kenya light", kproText: entry.kproText, intent, roasts: [record("1")] });
  });

  it("files the same curve generated again on the same entry", () => {
    expect(plan).toMatch(/\nprofile_modified:/);
    const first = store([], "1", { entry });
    const again = store(first.items, "2", { entry: { ...entry, kproText: stamped("01/05/2026 09:30:00") } });
    expect(again.id).toBe(first.id);
    expect(again.items).toHaveLength(1);
    expect(again.items[0].roasts).toEqual([record("1"), record("2")]);
  });

  it("gives another curve its own entry", () => {
    const first = store([], "1", { entry });
    const other = store(first.items, "2", { entry: { ...entry, kproText: `${entry.kproText}\nrecommended_level:4.4` } });
    expect(other.items).toHaveLength(2);
  });

  it("files a Library roast on its own item, even when another has the same curve", () => {
    const a = store([], "1", { entry }).items[0];
    const b = { ...a, id: "b", roasts: [] };
    const { items } = store([a, b], "2", { libraryId: "b", entry });
    expect(items.map((i) => i.roasts?.length)).toEqual([1, 1]);
  });

  it("keeps the roast when its Library item was deleted during the roast", () => {
    const { items } = store([], "1", { libraryId: "gone", entry });
    expect(items[0].roasts).toEqual([record("1")]);
  });

  it("names a roast with no profile and gives it no curve", () => {
    const planned = store([], "1", { entry });
    const { items } = store(planned.items, "2", { entry: null });
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ name: "Tueste", curveName: "Tueste", kproText: "", roasts: [record("2")] });
    expect(hasCurve(items[0])).toBe(false);
    // Two roasts with no profile are two roasts, not two sessions of one curve.
    expect(store(items, "3", { entry: null }).items).toHaveLength(3);
  });
});
