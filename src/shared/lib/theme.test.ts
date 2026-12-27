import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COLOUR_STYLES,
  THEME_COLOR,
  THEME_EVENT,
  applyTheme,
  dropUnsaved,
  installFiles,
  isColourStyle,
  isThemePref,
  loadColourStyle,
  loadThemePref,
  resolveTheme,
  saveColourStyle,
  saveThemePref,
  type ColourStyle,
  type ThemePref,
} from "./theme";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

/** The few browser objects theme.ts and the inline script touch. */
function fakePage(stored: Record<string, string>, prefersDark: boolean) {
  const data = new Map(Object.entries(stored));
  const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
  let themeColor = "";
  const meta = { setAttribute: (_: string, v: string) => void (themeColor = v) };
  const link = (href: string) => ({
    getAttribute: () => href,
    setAttribute: (_: string, v: string) => void (href = v),
  });
  const manifest = link("./manifest.webmanifest");
  const touchIcon = link("./icons/apple-touch-icon.png?v=3");
  const querySelector = (q: string) => (q.includes("manifest") ? manifest : q.includes("apple") ? touchIcon : meta);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
  vi.stubGlobal("document", { documentElement: root, querySelector });
  const events: string[] = [];
  const matchMedia = () => ({ matches: prefersDark });
  vi.stubGlobal("window", { matchMedia, dispatchEvent: (e: Event) => void events.push(e.type) });
  vi.stubGlobal("matchMedia", matchMedia);
  const files = () => ({ manifest: manifest.getAttribute(), touchIcon: touchIcon.getAttribute() });
  return { root, data, events, files, themeColor: () => themeColor };
}

/** Runs the script index.html runs before the first paint. */
function firstPaint(): void {
  const script = /<script>([\s\S]*?)<\/script>/.exec(read("index.html"))![1];
  new Function(script)();
}

afterEach(() => {
  vi.unstubAllGlobals();
  dropUnsaved(null);
});

describe("theme", () => {
  it("resolves system by the OS preference", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
  it("an explicit choice ignores the OS preference", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("validates stored values", () => {
    expect(isThemePref("light")).toBe(true);
    expect(isThemePref("sepia")).toBe(false);
    expect(isThemePref(null)).toBe(false);
    expect(isColourStyle("cherry")).toBe(true);
    expect(isColourStyle("sepia")).toBe(false);
  });
});

describe("colour style", () => {
  it.each<[string, Record<string, string>, ColourStyle]>([
    ["nothing saved", {}, "latte"],
    ["a saved choice", { "kaffe.colours": "green" }, "green"],
    ["an unknown value", { "kaffe.colours": "sepia" }, "latte"],
  ])("%s", (_, stored, expected) => {
    const page = fakePage(stored, true);
    expect(loadColourStyle()).toBe(expected);
    firstPaint();
    expect(page.root.dataset.style).toBe(expected);
  });

  it("a choice is kept and is on the page at once", () => {
    const page = fakePage({}, true);
    saveColourStyle("cherry");
    expect(page.data.get("kaffe.colours")).toBe("cherry");
    expect(page.root.dataset.style).toBe("cherry");
    expect(page.events).toEqual([THEME_EVENT]);
    expect(loadColourStyle()).toBe("cherry");
  });

  const cases = COLOUR_STYLES.flatMap((style) =>
    (["light", "dark", "system"] as ThemePref[]).flatMap((pref) => [true, false].map((osDark) => [style, pref, osDark] as const)),
  );
  it.each(cases)("%s with %s (OS dark: %s): the first paint matches the app", (style, pref, osDark) => {
    const page = fakePage({ "kaffe.colours": style, "kaffe.theme": pref }, osDark);
    const resolved = resolveTheme(pref, osDark);
    firstPaint();
    expect(page.root.dataset).toEqual({ theme: resolved, style });
    expect(page.themeColor()).toBe(THEME_COLOR[style][resolved]);
    const { manifest, touchIcon } = installFiles(style);
    expect(page.files()).toEqual({ manifest, touchIcon });
    applyTheme(resolved, style);
    expect(page.root.dataset).toEqual({ theme: resolved, style });
    expect(page.themeColor()).toBe(THEME_COLOR[style][resolved]);
    expect(page.files()).toEqual({ manifest, touchIcon });
  });

  it("a change of style points at that style's manifest and touch icon, and back", () => {
    const page = fakePage({}, true);
    for (const style of ["cherry", "green", "latte"] as const) {
      applyTheme("dark", style);
      const { manifest, touchIcon } = installFiles(style);
      expect(page.files()).toEqual({ manifest, touchIcon });
    }
  });

  it("the browser bar colour is each set's page colour", () => {
    const css = read("src/index.css");
    const ink = (selector: string) => {
      const block = css.slice(css.indexOf(`\n${selector} {`));
      return /--color-ink: (#[0-9a-f]{6});/.exec(block)![1];
    };
    for (const style of COLOUR_STYLES) {
      // Honey latte is the default: it needs no data-style, and its night set is the Tailwind theme.
      const name = style === "latte" ? "" : `[data-style="${style}"]`;
      expect(THEME_COLOR[style].dark).toBe(ink(style === "latte" ? "@theme" : `:root${name}`));
      expect(THEME_COLOR[style].light).toBe(ink(`:root${name}[data-theme="light"]`));
    }
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    expect([manifest.theme_color, manifest.background_color]).toEqual([THEME_COLOR.latte.dark, THEME_COLOR.latte.dark]);
  });
});

describe("a browser that refuses to save", () => {
  const refuse = (): never => {
    throw new Error("QuotaExceededError");
  };

  it.each([
    ["saving fails", (k: string) => (k === "kaffe.colours" ? "cherry" : "light")],
    ["storage is blocked", refuse],
  ])("%s: both choices are kept for the session", (_, getItem) => {
    fakePage({}, true);
    vi.stubGlobal("localStorage", { getItem, setItem: refuse });
    saveColourStyle("green");
    saveThemePref("dark");
    expect(loadColourStyle()).toBe("green");
    expect(loadThemePref()).toBe("dark");
  });

  it("a later save that works, or one from another tab, wins over the kept value", () => {
    const page = fakePage({}, true);
    const working = localStorage;
    vi.stubGlobal("localStorage", { getItem: working.getItem, setItem: refuse });
    saveColourStyle("green");
    saveThemePref("dark");
    vi.stubGlobal("localStorage", working);
    saveColourStyle("cherry");
    expect(loadColourStyle()).toBe("cherry");
    page.data.set("kaffe.colours", "latte");
    expect(loadColourStyle()).toBe("latte");
    page.data.set("kaffe.theme", "light");
    dropUnsaved("kaffe.theme"); // what useTheme does on the storage event
    expect(loadThemePref()).toBe("light");
  });
});
