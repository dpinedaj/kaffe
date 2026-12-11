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
  /** Boost-zone band fill (white, low opacity). */
  band: string;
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
