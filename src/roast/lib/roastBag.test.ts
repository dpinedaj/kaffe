import { describe, expect, it } from "vitest";
import { defaultIntent } from "./generate";
import { bagFromSaved, bagFromSession, roastedAtOf } from "./roastBag";
import type { SavedProfile } from "../../shared/lib/storage";

const saved = (over: Partial<SavedProfile> = {}): SavedProfile => ({
  id: "r1",
  name: "Kenya_AA",
  favorite: false,
  createdAt: "2026-05-01T08:00:00Z",
  kproText: "x",
  intent: defaultIntent(),
  curveName: "Kenya AA light",
  ...over,
});

describe("roastedAtOf", () => {
  const now = new Date("2026-06-01T10:00:00Z");
  it("prefers the roast day", () => expect(roastedAtOf({ roastedOn: "2026-05-20" }, now)).toBe("2026-05-20T12:00:00"));
  it("then the newest live record", () =>
    expect(roastedAtOf({ roasts: [{ id: "a", at: "2026-05-02T09:00:00Z" }, { id: "b", at: "2026-05-09T09:00:00Z" }] }, now)).toBe("2026-05-09T09:00:00Z"));
  it("then now", () => expect(roastedAtOf({}, now)).toBe(now.toISOString()));
});

describe("bagFromSaved", () => {
  it("keys on the Library id and carries the bean", () => {
    const b = bagFromSaved(saved({ roastedOn: "2026-05-20" }));
    expect(b.roastId).toBe("r1");
    expect(b.name).toBe("Kenya AA light");
    expect(b.process).toBe(defaultIntent().process);
    expect(b.roastedAt).toBe("2026-05-20T12:00:00");
  });
});

describe("bagFromSession", () => {
  const session = { id: "s1", startedAt: "2026-06-01T07:30:00Z" };
  it("uses the Library item when there is one, dated by the session", () => {
    const b = bagFromSession(session, "x", saved());
    expect(b.roastId).toBe("r1");
    expect(b.roastedAt).toBe(session.startedAt);
  });
  it("falls back to the session id and profile name", () => {
    expect(bagFromSession(session, "Plan A", undefined)).toEqual({ roastId: "s1", name: "Plan A", roastedAt: session.startedAt });
  });
});

describe("an entry with no curve", () => {
  it("goes to My coffees with its name and date only: there was no plan, so no bean", () => {
    const b = bagFromSaved(saved({ kproText: "", curveName: "Roast", roasts: [{ id: "a", at: "2026-05-09T09:00:00Z" }] }));
    expect(b).toEqual({ roastId: "r1", name: "Roast", roastedAt: "2026-05-09T09:00:00Z" });
  });
});
