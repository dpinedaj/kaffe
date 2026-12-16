/**
 * Light and dark palettes shared by the roast charts (card surface #ffffff / #111816). Bean is the accent ink,
 * RoR is orange and fan purple; the panes separate the series.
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

const DARK: ChartTheme = {
  bean: "#6fe0b8",
  ror: "#e8893a",
  fan: "#7c6bd6",
  beanW: 2.5,
  rorW: 1.75,
  fanW: 1.5,
  event: "#5d7068",
  label: "#b4c2bd",
  muted: "#93a49e",
  grid: "#24302c",
  band: "rgba(236,243,239,0.05)",
  zoneFill: "rgba(111,224,184,0.1)",
  zoneHatch: "rgba(111,224,184,0.3)",
  zoneEdge: "rgba(111,224,184,0.4)",
  surface: "#111816",
};

const LIGHT: ChartTheme = {
  ...DARK,
  bean: "#137a58",
  event: "#8a9a94",
  label: "#3f4f49",
  muted: "#566761",
  grid: "#dbe5e0",
  band: "rgba(16,34,29,0.05)",
  zoneFill: "rgba(19,122,88,0.1)",
  zoneHatch: "rgba(19,122,88,0.3)",
  zoneEdge: "rgba(19,122,88,0.4)",
  surface: "#ffffff",
};

/** Brighter, thicker variants for the high-contrast mode (data-contrast / prefers-contrast: more). */
const HIGH_DARK: ChartTheme = {
  ...DARK,
  bean: "#8ff0cc",
  ror: "#ffa24d",
  fan: "#a597ff",
  beanW: 3.25,
  rorW: 2.5,
  fanW: 2.25,
  event: "#b4c2bd",
  label: "#ffffff",
  muted: "#e0ebe6",
  grid: "#3d4f49",
  band: "rgba(236,243,239,0.1)",
  zoneFill: "rgba(143,240,204,0.18)",
  zoneHatch: "rgba(143,240,204,0.5)",
  zoneEdge: "rgba(143,240,204,0.7)",
};

const HIGH_LIGHT: ChartTheme = {
  ...LIGHT,
  bean: "#0b5a40",
  ror: "#b45d00",
  fan: "#5b49b8",
  beanW: 3.25,
  rorW: 2.5,
  fanW: 2.25,
  event: "#3f4f49",
  label: "#10221d",
  muted: "#26352f",
  grid: "#9fb3aa",
  band: "rgba(16,34,29,0.1)",
  zoneFill: "rgba(11,90,64,0.18)",
  zoneHatch: "rgba(11,90,64,0.5)",
  zoneEdge: "rgba(11,90,64,0.7)",
};

/** True when the page is in the light theme (`data-theme="light"` on the root). */
export function isLightTheme(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "light";
}

/** Palette for the resolved theme; charts call `useTheme()` so they re-render when it changes. */
export function chartTheme(high = false, light = isLightTheme()): ChartTheme {
  return high ? (light ? HIGH_LIGHT : HIGH_DARK) : light ? LIGHT : DARK;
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
