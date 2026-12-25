import { afterEach, describe, expect, it, vi } from "vitest";
import { loadByok, saveByok, forgetByok } from "./ai/byok";
import { loadLibrary, removeProfile, saveLibrary, type SavedProfile } from "./storage";

const refuse = (name: string) => () => {
  throw new DOMException("no", name);
};
const item = (id: string) => ({ id }) as SavedProfile;

describe("site data blocked", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the library and the AI key for the visit", () => {
    vi.stubGlobal("localStorage", { getItem: refuse("SecurityError"), setItem: refuse("SecurityError"), removeItem: refuse("SecurityError") });
    saveLibrary([item("a"), item("b")]);
    expect(removeProfile("a").map((p) => p.id)).toEqual(["b"]);
    expect(loadLibrary().map((p) => p.id)).toEqual(["b"]);
    saveByok({ provider: "openai", apiKey: "test-key", model: "m" } as Parameters<typeof saveByok>[0]);
    expect(loadByok()?.apiKey).toBe("test-key");
    forgetByok();
    expect(loadByok()).toBeNull();
  });

  it("still throws when the disk is full, so a lost save does not look done", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: refuse("QuotaExceededError") });
    expect(() => saveLibrary([item("c")])).toThrow();
  });
});
