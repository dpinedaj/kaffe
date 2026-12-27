import { dropInstallPrompt } from "./pwa";

export type ThemePref = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

/** Colour style: Honey latte (default), Coffee cherry, Kaffe green. Each has a day and a night set in index.css. */
export type ColourStyle = "latte" | "cherry" | "green";
export const COLOUR_STYLES: readonly ColourStyle[] = ["latte", "cherry", "green"];
export const DEFAULT_STYLE: ColourStyle = "latte";

/**
 * The files an install takes its icon from. Every style has its own manifest (same app id, only the icons differ) and
 * touch icon; Honey latte keeps the plain names it has always had. index.html repeats this before the first paint.
 */
export function installFiles(style: ColourStyle): { manifest: string; touchIcon: string; icon: string } {
  const suffix = style === DEFAULT_STYLE ? "" : `-${style}`;
  return {
    manifest: `./manifest${suffix}.webmanifest`,
    touchIcon: `./icons/apple-touch-icon${suffix}.png?v=3`,
    icon: `./icons/icon${suffix}-192.png?v=3`,
  };
}

export const THEME_KEY = "kaffe.theme";
export const STYLE_KEY = "kaffe.colours";
export const THEME_EVENT = "kaffe:theme";
/** Page background per style and theme (keep in step with --color-ink in index.css); used for the browser chrome colour. */
export const THEME_COLOR: Record<ColourStyle, Record<ResolvedTheme, string>> = {
  latte: { light: "#ebdfce", dark: "#080402" },
  cherry: { light: "#ecd3da", dark: "#060207" },
  green: { light: "#e4ebe1", dark: "#060a08" },
};

export function isThemePref(v: unknown): v is ThemePref {
  return v === "system" || v === "light" || v === "dark";
}

/** Choices the browser refused to save (storage full or blocked): they stand for this session. */
const unsaved = new Map<string, string>();

function readChoice(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeChoice(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
}

/** Another tab saved `key` (null: it cleared everything), so its value wins over one kept here. */
export function dropUnsaved(key: string | null): void {
  if (key === null) unsaved.clear();
  else unsaved.delete(key);
}

export function loadThemePref(): ThemePref {
  const v = readChoice(THEME_KEY);
  return isThemePref(v) ? v : "system";
}

export function saveThemePref(pref: ThemePref): void {
  writeChoice(THEME_KEY, pref);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(THEME_EVENT));
}

export function isColourStyle(v: unknown): v is ColourStyle {
  return COLOUR_STYLES.includes(v as ColourStyle);
}

export function loadColourStyle(): ColourStyle {
  const v = readChoice(STYLE_KEY);
  return isColourStyle(v) ? v : DEFAULT_STYLE;
}

export function saveColourStyle(style: ColourStyle): void {
  writeChoice(STYLE_KEY, style);
  if (typeof window === "undefined") return;
  // Set before anyone re-renders, so code that reads colours from the page while rendering sees the new set.
  document.documentElement.dataset.style = style;
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function resolveTheme(pref: ThemePref, prefersDark: boolean): ResolvedTheme {
  return pref === "system" ? (prefersDark ? "dark" : "light") : pref;
}

export function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : true;
}

export function applyTheme(resolved: ResolvedTheme, style: ColourStyle): void {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.style = style;
  root.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[style][resolved]);
  applyInstallFiles(style);
}

/** Points the page at the style's manifest and touch icon, so an install (or an installed app) takes that icon. */
function applyInstallFiles(style: ColourStyle): void {
  const files = installFiles(style);
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", files.touchIcon);
  const manifest = document.querySelector('link[rel="manifest"]');
  // Only a real change: Chrome starts its install check again each time, and drops the prompt it had offered.
  if (!manifest || manifest.getAttribute("href") === files.manifest) return;
  dropInstallPrompt();
  manifest.setAttribute("href", files.manifest);
}

/** Reads a CSS custom property (e.g. "--color-card") from the root at call time, so canvas/chart code follows the theme. */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
