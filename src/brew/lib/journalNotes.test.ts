import { describe, expect, it } from "vitest";
import type { TasteEntry } from "../../shared/lib/tasteLog";
import { withTasteNotes, type JournalEntry } from "./journal";

const brew = (at: string, taste?: JournalEntry["taste"]): JournalEntry => ({
  at,
  lot: "coffee:a",
  method: "v60",
  recipe: "V60",
  doseG: 15,
  waterG: 250,
  ratio: 16.7,
  grind: "medium",
  taste,
});
const cup = (at: string, over: Partial<TasteEntry> = {}): TasteEntry => ({
  at,
  lot: "coffee:a",
  method: "v60",
  balance: "sour",
  strength: "weak",
  ...over,
});

describe("withTasteNotes", () => {
  it("fills an old brew's note, stars and flavours from the taste saved after it", () => {
    const [e] = withTasteNotes([brew("2026-12-09T08:00:00Z", { balance: "sour", strength: "weak" })], [
      cup("2026-12-09T08:20:00Z", { note: "Masomenos", stars: 3, flavors: ["fruity"] }),
    ]);
    expect(e.taste).toEqual({ balance: "sour", strength: "weak", note: "Masomenos", stars: 3, flavors: ["fruity"] });
  });

  it("keeps what the journal already has and ignores other lots, verdicts and far-off cups", () => {
    const own = brew("2026-12-09T08:00:00Z", { balance: "sour", strength: "weak", note: "mine" });
    const tastes = [
      cup("2026-12-09T08:10:00Z", { note: "other", lot: "coffee:b" }),
      cup("2026-12-09T08:10:00Z", { note: "bitter one", balance: "bitter" }),
      cup("2026-12-09T20:00:00Z", { note: "much later" }),
    ];
    expect(withTasteNotes([own], tastes)[0].taste?.note).toBe("mine");
    const bare = brew("2026-12-09T08:00:00Z", { balance: "sour", strength: "weak" });
    expect(withTasteNotes([bare], tastes)[0].taste?.note).toBeUndefined();
  });

  it("uses each taste once and leaves untasted brews alone", () => {
    const a = brew("2026-12-09T08:00:00Z", { balance: "sour", strength: "weak" });
    const b = brew("2026-12-09T08:05:00Z", { balance: "sour", strength: "weak" });
    const out = withTasteNotes([b, a, brew("2026-12-09T07:00:00Z")], [cup("2026-12-09T08:06:00Z", { note: "one" })]);
    expect(out.filter((e) => e.taste?.note === "one")).toHaveLength(1);
    expect(out[2].taste).toBeUndefined();
  });
});
