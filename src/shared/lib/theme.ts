export type ThemePref = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

/** Colour style: Honey latte (default), Coffee cherry, Kaffe green. Each has a day and a night set in index.css. */
export type ColourStyle = "latte" | "cherry" | "green";
export const COLOUR_STYLES: readonly ColourStyle[] = ["latte", "cherry", "green"];
export const DEFAULT_STYLE: ColourStyle = "latte";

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

export function loadThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isThemePref(v) ? v : "system";
  } catch {
    return "system";
  }
}

export function saveThemePref(pref: ThemePref): void {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* storage unavailable: the choice lasts for this session only */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(THEME_EVENT));
}

export function isColourStyle(v: unknown): v is ColourStyle {
  return COLOUR_STYLES.includes(v as ColourStyle);
}

export function loadColourStyle(): ColourStyle {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return isColourStyle(v) ? v : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE;
  }
}

export function saveColourStyle(style: ColourStyle): void {
  try {
    localStorage.setItem(STYLE_KEY, style);
  } catch {
    /* storage unavailable: the choice lasts for this session only */
  }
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
}

/** Reads a CSS custom property (e.g. "--color-card") from the root at call time, so canvas/chart code follows the theme. */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
