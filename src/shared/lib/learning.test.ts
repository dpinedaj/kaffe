import { beforeEach, describe, expect, it } from "vitest";
import { loadLearning, saveLearning } from "./learning";

beforeEach(() => {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
});

describe("learning mode preference", () => {
  it("is off until switched on", () => {
    expect(loadLearning()).toBe(false);
    saveLearning(true);
    expect(loadLearning()).toBe(true);
    saveLearning(false);
    expect(loadLearning()).toBe(false);
  });
});
