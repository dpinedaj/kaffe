import { DEFAULT_STYLE, isColourStyle, type ColourStyle } from "../../shared/lib/theme";

/**
 * Chart palettes per colour style, by night and by day, each with a high-contrast variant. Values: design/tokens.md
 * (the same names as --bean, --hair, --chart-* and --band-* in index.css). RoR is orange and fan purple in every style;
 * the panes separate the series.
 */
export interface ChartTheme {
  bean: string;
  ror: string;
  fan: string;
  beanW: number;
  rorW: number;
  fanW: number;
  /** Event hairlines (colour change, first crack, drop). */
  event: string;
  /** Text on event labels and pane titles. */
  label: string;
  muted: string;
  grid: string;
  /** Boost-zone band: tint (positive), 45-degree hatch lines (negative), edge lines. */
  band: string;
  zoneFill: string;
  zoneHatch: string;
  zoneEdge: string;
  surface: string;
}

/** The colours a style sets; the rest (line widths, RoR, fan, the neutral band) is shared. */
type Colours = Pick<ChartTheme, "bean" | "event" | "label" | "muted" | "grid" | "zoneFill" | "zoneHatch" | "zoneEdge" | "surface">;

const zone = (rgb: string, fill: number, hatch: number, edge: number) => ({
  zoneFill: `rgba(${rgb},${fill})`,
  zoneHatch: `rgba(${rgb},${hatch})`,
  zoneEdge: `rgba(${rgb},${edge})`,
});

const DARK_BASE = { ror: "#e8893a", fan: "#7c6bd6", beanW: 2.5, rorW: 1.75, fanW: 1.5, band: "rgba(236,243,239,0.05)" };
const LIGHT_BASE = { ...DARK_BASE, band: "rgba(16,34,29,0.05)" };
/** Brighter, thicker lines for the high-contrast mode (data-contrast / prefers-contrast: more). */
const WIDE = { beanW: 3.25, rorW: 2.5, fanW: 2.25 };
const HIGH_DARK_BASE = { ...WIDE, ror: "#ffa24d", fan: "#a597ff", band: "rgba(236,243,239,0.1)" };
const HIGH_LIGHT_BASE = { ...WIDE, ror: "#b45d00", fan: "#5b49b8", band: "rgba(16,34,29,0.1)" };

interface StyleColours {
  dark: Colours;
  light: Colours;
  highDark: Omit<Colours, "surface">;
  highLight: Omit<Colours, "surface">;
}

const STYLES: Record<ColourStyle, StyleColours> = {
  latte: {
    dark: { bean: "#ffe3bd", event: "#8a6a52", label: "#e8d2ba", muted: "#d3b79b", grid: "#533823", ...zone("240,174,85", 0.14, 0.35, 0.5), surface: "#24160d" },
    light: { bean: "#5e2a08", event: "#a48a72", label: "#442d1b", muted: "#4b3321", grid: "#e4d3bf", ...zone("138,74,24", 0.14, 0.35, 0.5), surface: "#fff8ee" },
    highDark: { bean: "#fff1da", event: "#e8d2ba", label: "#ffffff", muted: "#f7e9d8", grid: "#80603f", ...zone("255,199,120", 0.2, 0.55, 0.75) },
    highLight: { bean: "#3d1a03", event: "#442d1b", label: "#1f1006", muted: "#2f1d10", grid: "#b89c7e", ...zone("100,48,8", 0.2, 0.55, 0.75) },
  },
  cherry: {
    dark: { bean: "#ffd3de", event: "#8d5b75", label: "#e8ccda", muted: "#d2adc0", grid: "#512a42", ...zone("255,125,156", 0.14, 0.35, 0.5), surface: "#1e0e18" },
    light: { bean: "#7d1034", event: "#a98290", label: "#452532", muted: "#4a2a36", grid: "#ecd0d8", ...zone("168,31,75", 0.14, 0.35, 0.5), surface: "#fff6f8" },
    highDark: { bean: "#ffe9ef", event: "#e8ccda", label: "#ffffff", muted: "#f7e3eb", grid: "#804b69", ...zone("255,159,182", 0.2, 0.55, 0.75) },
    highLight: { bean: "#560720", event: "#452532", label: "#1f0a12", muted: "#341b26", grid: "#c095a3", ...zone("130,16,54", 0.2, 0.55, 0.75) },
  },
  green: {
    dark: { bean: "#6fe0b8", event: "#5d7068", label: "#b4c2bd", muted: "#93a49e", grid: "#24302c", ...zone("111,224,184", 0.1, 0.3, 0.4), surface: "#111816" },
    light: { bean: "#137a58", event: "#8a9a94", label: "#3f4f49", muted: "#566761", grid: "#dbe5e0", ...zone("19,122,88", 0.1, 0.3, 0.4), surface: "#ffffff" },
    highDark: { bean: "#8ff0cc", event: "#b4c2bd", label: "#ffffff", muted: "#e0ebe6", grid: "#3d4f49", ...zone("143,240,204", 0.18, 0.5, 0.7) },
    highLight: { bean: "#0b5a40", event: "#3f4f49", label: "#10221d", muted: "#26352f", grid: "#9fb3aa", ...zone("11,90,64", 0.18, 0.5, 0.7) },
  },
};

const PALETTES = Object.fromEntries(
  Object.entries(STYLES).map(([style, c]) => [
    style,
    {
      dark: { ...DARK_BASE, ...c.dark },
      light: { ...LIGHT_BASE, ...c.light },
      highDark: { ...DARK_BASE, ...c.dark, ...HIGH_DARK_BASE, ...c.highDark },
      highLight: { ...LIGHT_BASE, ...c.light, ...HIGH_LIGHT_BASE, ...c.highLight },
    },
  ]),
) as Record<ColourStyle, Record<keyof StyleColours, ChartTheme>>;

/** True when the page is in the light theme (`data-theme="light"` on the root). */
export function isLightTheme(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "light";
}

/** The colour style in use (`data-style` on the root). */
export function currentStyle(): ColourStyle {
  const v = typeof document !== "undefined" ? document.documentElement.dataset.style : undefined;
  return isColourStyle(v) ? v : DEFAULT_STYLE;
}

/** Palette for the resolved theme and colour style; charts call `useTheme()` so they re-render when either changes. */
export function chartTheme(high = false, light = isLightTheme(), style = currentStyle()): ChartTheme {
  const p = PALETTES[style];
  return high ? (light ? p.highLight : p.highDark) : light ? p.light : p.dark;
}

/** True when a high-contrast root (data-contrast="high") is on the page or the OS asks for more contrast. */
export function isHighContrast(): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector('[data-contrast="high"]')) return true;
  return typeof matchMedia === "function" && matchMedia("(prefers-contrast: more)").matches;
}

export interface Pane {
  top: number;
  height: number;
}

/** Bean / RoR / fan share of the stacked plot height. */
export const PANE_FRACTIONS = [0.62, 0.23, 0.15] as const;

/** Split `height` (from `top`) into stacked panes by fraction, with `gap` px between them. */
export function paneLayout(top: number, height: number, gap: number, fractions: readonly number[] = PANE_FRACTIONS): Pane[] {
  const usable = Math.max(0, height - gap * (fractions.length - 1));
  const sum = fractions.reduce((a, b) => a + b, 0) || 1;
  let y = top;
  return fractions.map((f) => {
    const h = (usable * f) / sum;
    const p = { top: y, height: h };
    y += h + gap;
    return p;
  });
}

/** Fan RPM tick label: 14700 -> "14.7k". */
export function fanTickLabel(rpm: number): string {
  return `${Number((rpm / 1000).toFixed(1))}k`;
}

const NICE_MULT = [1, 2, 4, 5, 10];

/** Smallest "nice" step (1, 2, 4, 5 x 10^k) that fits `span` into at most `count` intervals. */
export function niceStep(span: number, count: number): number {
  const raw = Math.max(span, 1e-9) / Math.max(1, count);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of NICE_MULT) if (m * pow >= raw - 1e-12) return m * pow;
  return 10 * pow;
}

export function niceCeil(v: number, step: number): number {
  return Math.ceil(v / step - 1e-9) * step;
}

export function niceFloor(v: number, step: number): number {
  return Math.floor(v / step + 1e-9) * step;
}

export interface NiceScale {
  min: number;
  max: number;
  ticks: number[];
}

/** Domain rounded outward to a nice step, with a tick at every step (about `count` intervals). */
export function niceScale(lo: number, hi: number, count: number): NiceScale {
  if (!(hi > lo)) hi = lo + 1;
  const step = niceStep(hi - lo, count);
  const min = niceFloor(lo, step);
  let max = niceCeil(hi, step);
  if (max <= min) max = min + step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step * 1e-6; v += step) ticks.push(Number(v.toFixed(6)));
  return { min, max, ticks };
}

export interface ChipIn {
  /** Zone start in px. */
  x: number;
  full: string;
  short: string;
}
export interface ChipOut {
  x: number;
  w: number;
  text: string;
}

/**
 * Lay out zone chips along one row without overlapping each other or the obstacles (pane title, event labels).
 * Each chip starts at its zone start and is nudged right; when it does not fit the long text is dropped for the short one.
 */
export function placeChips(
  items: ChipIn[],
  obstacles: { x0: number; x1: number }[],
  o: { minX: number; maxX: number; charW?: number; pad?: number; gap?: number; withName: boolean },
): ChipOut[] {
  const charW = o.charW ?? 6.6;
  const pad = o.pad ?? 10;
  const gap = o.gap ?? 4;
  const taken = [...obstacles];
  const out: ChipOut[] = [];
  for (const it of [...items].sort((a, b) => a.x - b.x)) {
    const tryPlace = (text: string): ChipOut | null => {
      const w = text.length * charW + pad;
      let x = Math.max(o.minX, it.x);
      for (let guard = 0; guard < 20; guard++) {
        const hit = taken.find((r) => x < r.x1 + gap && x + w > r.x0 - gap);
        if (!hit) return x + w <= o.maxX ? { x, w, text } : null;
        x = hit.x1 + gap;
      }
      return null;
    };
    const placed = (o.withName ? tryPlace(it.full) : null) ?? tryPlace(it.short);
    if (placed) {
      out.push(placed);
      taken.push({ x0: placed.x, x1: placed.x + placed.w });
    }
  }
  return out;
}
