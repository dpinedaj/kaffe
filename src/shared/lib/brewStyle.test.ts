import { beforeEach, describe, expect, it } from "vitest";
import { loadBrewStyle, saveBrewStyle } from "./brewStyle";

beforeEach(() => {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
});

describe("brew style preference", () => {
  it("is Tuned until someone chooses, so existing users see no change", () => {
    expect(loadBrewStyle()).toBe("tuned");
  });
  it("remembers Everyday and goes back to Tuned", () => {
    saveBrewStyle("everyday");
    expect(loadBrewStyle()).toBe("everyday");
    saveBrewStyle("tuned");
    expect(loadBrewStyle()).toBe("tuned");
  });
  it("ignores a stored junk value", () => {
    localStorage.setItem("kaffe.brewStyle", "banana");
    expect(loadBrewStyle()).toBe("tuned");
  });
});
