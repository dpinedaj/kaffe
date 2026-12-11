/**
 * Calm dark theme shared by the roast charts (dark surface #1c1c1e). Bean is the only saturated element;
 * RoR and fan are muted so the panes, not the hue, separate the series. Palette checked against #1c1c1e.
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

const BASE: ChartTheme = {
  bean: "#0a84ff",
  ror: "#c08a3e",
  fan: "#9b7be0",
  beanW: 2.5,
  rorW: 1.75,
  fanW: 1.5,
  event: "#636366",
  label: "#aeaeb2",
  muted: "#8e8e93",
  grid: "#2c2c2e",
  band: "rgba(255,255,255,0.05)",
  zoneFill: "#0a84ff1a",
  zoneHatch: "#0a84ff4d",
  zoneEdge: "#0a84ff66",
  surface: "#1c1c1e",
};

/** Brighter, thicker variant for the high-contrast mode (data-contrast / prefers-contrast: more). */
const HIGH: ChartTheme = {
  ...BASE,
  bean: "#5ac8fa",
  ror: "#ff9f0a",
  fan: "#bf5af2",
  beanW: 3.25,
  rorW: 2.5,
  fanW: 2.25,
  event: "#aeaeb2",
  label: "#ffffff",
  muted: "#e5e5ea",
  grid: "#48484a",
  band: "rgba(255,255,255,0.1)",
  zoneFill: "rgba(90,200,250,0.18)",
  zoneHatch: "rgba(90,200,250,0.5)",
  zoneEdge: "rgba(90,200,250,0.7)",
};

export function chartTheme(high = false): ChartTheme {
  return high ? HIGH : BASE;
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
