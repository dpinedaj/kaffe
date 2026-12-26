import { recipeText, type RecipeKey } from "../../i18n/recipeCopy";
import type { Locale } from "../../i18n/translate";
import {
  INSTANT_KINDS,
  type BrewMethod,
  type BrewStep,
  type Grind,
  type StepKind,
  type StepMotion,
  type SwitchMode,
} from "./brewCatalogue";
import { stepSeconds } from "./brewTimer";
import type { RoastStyleId } from "../../shared/lib/knowledge";

export interface BrewStepCtx {
  locale: Locale;
  method: BrewMethod;
  coffeeG: number;
  waterG: number;
  bypassG?: number;
  kettleC: number;
  timeS: number;
  grind: Grind;
  gassy: boolean;
  natural: boolean;
  roastStyle: RoastStyleId;
  switchMode?: SwitchMode;
  technique?: string;
  startC?: number;
  finishC?: number;
}

type Vars = Record<string, string | number>;

function tx(ctx: BrewStepCtx, key: RecipeKey, vars?: Vars): string {
  return recipeText(ctx.locale, key, vars);
}

function at(ctx: BrewStepCtx, key: RecipeKey): string {
  return tx(ctx, key);
}

/** The untimed setup card: kettle, dose, grind and the brewer's own rinse / load. */
function prep(ctx: BrewStepCtx, key: string, vars?: Vars): BrewStep {
  const all: Vars = {
    coffee: ctx.coffeeG,
    w: ctx.waterG,
    temp: `${ctx.kettleC.toFixed(0)} °C`,
    grind: tx(ctx, `step.grind.${ctx.grind}` as RecipeKey),
    ...vars,
  };
  return {
    at: at(ctx, "step.at.prep"),
    title: tx(ctx, `${key}.title` as RecipeKey),
    detail: tx(ctx, `${key}.detail` as RecipeKey, all),
  };
}

function stallOf(ctx: BrewStepCtx): string {
  return ctx.natural ? tx(ctx, "step.stall.natural") : "";
}

function formatRatio(ratio: number): string {
  const rounded = Math.round(ratio * 10) / 10;
  return Number.isInteger(rounded) ? `1:${rounded}` : `1:${rounded.toFixed(1)}`;
}

function formatBrewTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}

function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

/** Running totals for `count` equal pours from `before` g up to `total` g; the last one lands on `total`. */
function evenTargets(before: number, total: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? total : Math.round(before + ((total - before) * (i + 1)) / count),
  );
}

/** One card per pour, so the timer warns before each one instead of hiding pours 3–5 in a single card. */
function pourSeries(
  times: number[],
  targets: number[],
  before: number,
  title: (n: number) => string,
  detail: (i: number, g: number, to: number) => string,
  firstN: number,
  opts: PourOpts = {},
): BrewStep[] {
  let prev = before;
  return times.map((sec, i) => {
    const to = targets[i];
    const g = to - prev;
    const from = prev;
    prev = to;
    return pourStep({ at: clock(sec), title: title(firstN + i), detail: detail(i, g, to) }, from, to, opts);
  });
}


/**
 * Default pour speed used to size the pour window when a recipe does not publish an end time.
 * Kaffe heuristic for a gooseneck kettle (about 5 g/s); a pour shorter than 5 s is not realistic.
 */
export const POUR_RATE_GPS = 5;
const MIN_POUR_S = 5;
/** Always leave at least this long between the end of a pour and the next card. */
const MIN_GAP_S = 5;
/** A pour window is never squeezed past this speed (g/s); the card before it ends later instead. */
const MAX_POUR_GPS = 8;

interface PourOpts {
  /** Published end of this pour, seconds from the start (overrides the default pour rate). */
  endS?: number;
  motion?: StepMotion;
}

/** A pour with a scale target: the timer shows "pour to {toG} g" and ramps the expected reading. */
function pourStep(step: BrewStep, fromG: number, toG: number, opts: PourOpts = {}, kind: StepKind = "pour"): BrewStep {
  return {
    ...step,
    kind,
    fromG,
    toG,
    ...(opts.endS != null ? { pourEndS: opts.endS } : {}),
    ...(opts.motion ? { motion: opts.motion } : {}),
  };
}

function bloomStep(step: BrewStep, fromG: number, toG: number, opts: PourOpts = {}): BrewStep {
  return pourStep(step, fromG, toG, opts, "bloom");
}

/** A non-pour action: an instant one (open / close / remove / flip / serve) or a timed stir, swirl or press. */
function act(step: BrewStep, kind: StepKind, motion?: StepMotion): BrewStep {
  return { ...step, kind, ...(motion ? { motion } : {}) };
}

/**
 * Give every pour its end time: the published one if the recipe has it, otherwise the grams at
 * POUR_RATE_GPS, but always at least MIN_GAP_S before the next card so there is a wait phase to read.
 */
function finalizeSteps(ctx: BrewStepCtx, steps: BrewStep[]): BrewStep[] {
  const starts = steps.map((st) => stepSeconds(st.at));
  return steps.map((st, i) => {
    if (st.kind && INSTANT_KINDS.includes(st.kind)) return st;
    if (st.toG == null) return st;
    const s = starts[i];
    if (s == null) return st;
    const grams = Math.max(0, st.toG - (st.fromG ?? 0));
    const need = Math.max(MIN_POUR_S, Math.ceil(grams / POUR_RATE_GPS));
    const later = starts.filter((x): x is number => x != null && x > s);
    // The last card runs to the end of the brew, but never so short that its own pour does not fit.
    const nextS = later.length ? Math.min(...later) : Math.max(ctx.timeS, s + need + MIN_GAP_S);
    let end: number;
    if (st.pourEndS != null) end = Math.min(st.pourEndS, nextS);
    else {
      end = Math.max(s + 1, Math.min(s + need, nextS - MIN_GAP_S));
      // Keep the speed humanly possible: if the next card is close, use the gap before it.
      end = Math.min(nextS, Math.max(end, s + Math.ceil(grams / MAX_POUR_GPS)));
    }
    // "{pourEnd}" / "{pourSec}" in a card's text name the window the timer shows, so text and card never disagree.
    const detail = st.detail.replaceAll("{pourEnd}", clock(end)).replaceAll("{pourSec}", String(end - s));
    return { ...st, detail, pourEndS: end };
  });
}

function switchSteps(ctx: BrewStepCtx, bloom: number, temp: string, t: string, stall: string): BrewStep[] {
  const w = ctx.waterG;
  const mode = ctx.technique ?? ctx.switchMode ?? "steep";
  const bloomG = Math.round(ctx.coffeeG * (ctx.gassy ? 3 : 2.5));
  const bloomWait = ctx.gassy ? 60 : 40;
  if (mode === "standard") {
    // Hario's Switch recipe: closed bloom ~3.3x the dose (50 g on 15 g) for 30 s, fill closed, open at 2:00, swirl to level the bed.
    const bloomS = Math.round(ctx.coffeeG * 3.3);
    const waitS = ctx.gassy ? 45 : 30;
    return [
      prep(ctx, "step.switch.steep.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.switch.standard.bloom.title"), detail: tx(ctx, "step.switch.standard.bloom.detail", { bloom: bloomS, wait: waitS }) }, 0, bloomS),
      pourStep({ at: clock(waitS), title: tx(ctx, "step.switch.standard.fill.title"), detail: tx(ctx, "step.switch.standard.fill.detail", { w, temp }) }, bloomS, w),
      act({ at: "2:00", title: tx(ctx, "step.switch.standard.open.title"), detail: tx(ctx, "step.switch.standard.open.detail", { t, stall }) }, "open"),
    ];
  }
  if (mode === "bull") {
    return [
      prep(ctx, "step.switch.bull.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.switch.bull.pour.title"), detail: tx(ctx, "step.switch.bull.pour.detail", { g: Math.round(w * 0.4), temp }) }, 0, Math.round(w * 0.4)),
      pourStep({ at: "0:55", title: tx(ctx, "step.switch.bull.steep.title"), detail: tx(ctx, "step.switch.bull.steep.detail", { mid: Math.round(w * 0.8), w }) }, Math.round(w * 0.4), w),
      act({ at: "2:00", title: tx(ctx, "step.switch.bull.drain.title"), detail: tx(ctx, "step.switch.bull.drain.detail", { t, stall }) }, "open"),
    ];
  }
  if (mode === "jaafar") {
    const half = Math.round(w / 2);
    return [
      prep(ctx, "step.switch.jaafar.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.switch.jaafar.open.title"), detail: tx(ctx, "step.switch.jaafar.open.detail", { half, temp }) }, 0, half, { motion: "spiral" }),
      pourStep({ at: "1:00", title: tx(ctx, "step.switch.jaafar.close.title"), detail: tx(ctx, "step.switch.jaafar.close.detail", { w }) }, half, w),
      act({ at: "2:00", title: tx(ctx, "step.switch.jaafar.drain.title"), detail: tx(ctx, "step.switch.jaafar.drain.detail", { t, stall }) }, "open"),
    ];
  }
  if (mode === "fukahori") {
    const bloomAmt = Math.max(bloom, Math.round(ctx.coffeeG * 3.5));
    return [
      prep(ctx, "step.switch.fukahori.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.switch.fukahori.bloom.title"), detail: tx(ctx, "step.switch.fukahori.bloom.detail", { bloom: bloomAmt, temp, wait: bloomWait }) }, 0, bloomAmt, { motion: "swirl" }),
      pourStep({ at: clock(bloomWait), title: tx(ctx, "step.switch.fukahori.pour.title"), detail: tx(ctx, "step.switch.fukahori.pour.detail", { w }) }, bloomAmt, w),
      act({ at: t, title: tx(ctx, "step.switch.fukahori.cut.title"), detail: tx(ctx, "step.switch.fukahori.cut.detail", { t, stall }) }, "remove", "close"),
    ];
  }
  if (mode === "hybrid") {
    return [
      prep(ctx, "step.switch.hybrid.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.switch.hybrid.bloom.title"), detail: tx(ctx, "step.switch.hybrid.bloom.detail", { bloom: bloomG, temp, wait: bloomWait }) }, 0, bloomG),
      pourStep({ at: clock(bloomWait), title: tx(ctx, "step.switch.hybrid.open.title"), detail: tx(ctx, "step.switch.hybrid.open.detail", { a: Math.round(w * 0.4) }) }, bloomG, Math.round(w * 0.4)),
      pourStep({ at: clock(bloomWait + 45), title: tx(ctx, "step.switch.hybrid.second.title"), detail: tx(ctx, "step.switch.hybrid.second.detail", { b: Math.round(w * (2 / 3)) }) }, Math.round(w * 0.4), Math.round(w * (2 / 3))),
      pourStep({ at: clock(bloomWait + 90), title: tx(ctx, "step.switch.hybrid.last.title"), detail: tx(ctx, "step.switch.hybrid.last.detail", { w, until: clock(bloomWait + 135) }) }, Math.round(w * (2 / 3)), w),
      act({ at: clock(bloomWait + 135), title: tx(ctx, "step.switch.hybrid.drain.title"), detail: tx(ctx, "step.switch.hybrid.drain.detail", { t }) }, "open"),
    ];
  }
  if (mode === "hold") {
    const first = Math.round(w * 0.6);
    return [
      prep(ctx, "step.switch.hold.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.switch.hold.bloom.title"), detail: tx(ctx, "step.switch.hold.bloom.detail", { bloom: bloomG, temp, wait: bloomWait }) }, 0, bloomG),
      pourStep({ at: clock(bloomWait), title: tx(ctx, "step.switch.hold.first.title"), detail: tx(ctx, "step.switch.hold.first.detail", { first, until: clock(bloomWait + 40) }) }, bloomG, first),
      pourStep({ at: clock(bloomWait + 40), title: tx(ctx, "step.switch.hold.last.title"), detail: tx(ctx, "step.switch.hold.last.detail", { w }) }, first, w),
      { at: t, title: tx(ctx, "step.switch.hold.draw.title"), detail: tx(ctx, "step.switch.hold.draw.detail", { t, stall }) },
    ];
  }
  if (mode === "double") {
    const first = Math.round(w * (100 / 220));
    return [
      prep(ctx, "step.switch.double.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.switch.double.first.title"), detail: tx(ctx, "step.switch.double.first.detail", { first, temp }) }, 0, first),
      act({ at: "0:40", title: tx(ctx, "step.switch.double.drain1.title"), detail: tx(ctx, "step.switch.double.drain1.detail") }, "open"),
      pourStep({ at: "0:45", title: tx(ctx, "step.switch.double.second.title"), detail: tx(ctx, "step.switch.double.second.detail", { w, temp }) }, first, w),
      act({ at: "1:50", title: tx(ctx, "step.switch.double.drain2.title"), detail: tx(ctx, "step.switch.double.drain2.detail", { t, stall }) }, "open"),
    ];
  }
  return [
    prep(ctx, "step.switch.steep.prep"),
    bloomStep({ at: "0:00", title: tx(ctx, "step.switch.steep.bloom.title"), detail: tx(ctx, "step.switch.steep.bloom.detail", { bloom: bloomG }) }, 0, bloomG, { motion: "swirl" }),
    pourStep({ at: clock(ctx.gassy ? 45 : 30), title: tx(ctx, "step.switch.steep.fill.title"), detail: tx(ctx, "step.switch.steep.fill.detail", { w, temp }) }, bloomG, w),
    act({ at: "2:00", title: tx(ctx, "step.switch.steep.stir.title"), detail: tx(ctx, "step.switch.steep.stir.detail") }, "stir", "stir-ns-ew"),
    act({ at: "2:15", title: tx(ctx, "step.switch.steep.open.title"), detail: tx(ctx, "step.switch.steep.open.detail", { t }) }, "open"),
  ];
}

function v60Steps(ctx: BrewStepCtx, bloom: number, pour60: number, temp: string, t: string, stall: string): BrewStep[] {
  const w = ctx.waterG;
  const mode = ctx.technique ?? "hoffmann";
  // Hario's basic recipe: bloom ~3x the dose (45 g on 15 g), 30-45 s, pour to 60%, pour to the full water. No stir.
  if (mode === "standard") {
    return standardPourSteps(ctx, prep(ctx, "step.daily.prep", { brewer: "V60" }), temp, t, stall, { bloom: Math.round(ctx.coffeeG * 3) });
  }
  if (mode === "kasuya-acid" || mode === "kasuya-sweet") {
    const first40 = Math.round(w * 0.4);
    const pour1 = Math.round(first40 * (mode === "kasuya-acid" ? 0.58 : 0.42));
    const pour2 = first40 - pour1;
    return [
      prep(ctx, "step.v60.kasuya.prep"),
      bloomStep(
        {
          at: "0:00",
          title: tx(ctx, mode === "kasuya-acid" ? "step.v60.kasuya.p1.acid" : "step.v60.kasuya.p1.sweet"),
          detail: tx(ctx, "step.v60.kasuya.p1.detail", { pour1, temp }),
        },
        0,
        pour1,
      ),
      pourStep({ at: "0:45", title: tx(ctx, "step.v60.kasuya.p2.title"), detail: tx(ctx, "step.v60.kasuya.p2.detail", { pour2, first40 }) }, pour1, first40),
      ...pourSeries(
        [90, 135, 165],
        evenTargets(first40, w, 3),
        first40,
        (n) => tx(ctx, "step.pour.title", { n }),
        (i, g, to) => tx(ctx, i === 0 ? "step.v60.kasuya.later.first" : "step.v60.kasuya.later.detail", { g, to }),
        3,
      ),
      act({ at: "3:30", title: tx(ctx, "step.v60.kasuya.lift.title"), detail: tx(ctx, "step.v60.kasuya.lift.detail", { t, stall }) }, "remove"),
    ];
  }
  if (mode === "chad") {
    return [
      prep(ctx, "step.v60.chad.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.chad.bloom.title"), detail: tx(ctx, "step.v60.chad.bloom.detail", { bloom }) }, 0, bloom),
      pourStep({ at: "0:30", title: tx(ctx, "step.v60.chad.pour.title"), detail: tx(ctx, "step.v60.chad.pour.detail", { w }) }, bloom, w, { motion: "center" }),
      { at: t, title: tx(ctx, "step.v60.chad.draw.title"), detail: tx(ctx, "step.v60.chad.draw.detail", { t, stall }) },
    ];
  }
  if (mode === "rao") {
    const first = Math.round(ctx.coffeeG * 3);
    const mid = Math.round(w * (200 / 330));
    return [
      prep(ctx, "step.v60.rao.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.rao.bloom.title"), detail: tx(ctx, "step.v60.rao.bloom.detail", { first, temp }) }, 0, first, { motion: "swirl" }),
      pourStep({ at: "0:40", title: tx(ctx, "step.v60.rao.p1.title"), detail: tx(ctx, "step.v60.rao.p1.detail", { mid }) }, first, mid),
      pourStep({ at: "1:30", title: tx(ctx, "step.v60.rao.p2.title"), detail: tx(ctx, "step.v60.rao.p2.detail", { w, t }) }, mid, w),
    ];
  }
  if (mode === "hedrick") {
    const first = Math.round(ctx.coffeeG * 3);
    const second = first * 2;
    const b1 = ctx.gassy ? 45 : 30;
    const b2 = ctx.gassy ? 90 : 60;
    return [
      prep(ctx, "step.v60.hedrick.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.hedrick.b1.title"), detail: tx(ctx, "step.v60.hedrick.b1.detail", { first, temp, wait: b1 }) }, 0, first, { motion: "center" }),
      bloomStep({ at: clock(b1), title: tx(ctx, "step.v60.hedrick.b2.title"), detail: tx(ctx, "step.v60.hedrick.b2.detail", { second }) }, first, second, { motion: "center" }),
      pourStep({ at: clock(b2), title: tx(ctx, "step.v60.hedrick.pour.title"), detail: tx(ctx, "step.v60.hedrick.pour.detail", { w, t }) }, second, w, { motion: "center" }),
    ];
  }
  if (mode === "winton") {
    const pour = Math.round(w / 5);
    const cool = ctx.finishC ?? 88;
    return [
      prep(ctx, "step.v60.winton.prep", { cool }),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.winton.bloom.title"), detail: tx(ctx, "step.v60.winton.bloom.detail", { pour, temp }) }, 0, pour, { motion: "center" }),
      ...pourSeries(
        [30, 60, 90, 120],
        evenTargets(pour, w, 4),
        pour,
        (n) => tx(ctx, "step.pour.title", { n }),
        (i, g, to) => tx(ctx, i === 0 ? "step.v60.winton.pour.first" : "step.v60.winton.pour.detail", { g, to, cool }),
        2,
      ),
      act({ at: t, title: tx(ctx, "step.v60.winton.swirl.title"), detail: tx(ctx, "step.v60.winton.swirl.detail", { t, stall }) }, "swirl", "swirl"),
    ];
  }
  if (mode === "hoffmann1") {
    const pulse = Math.round(w / 5);
    return [
      prep(ctx, "step.v60.hoffmann1.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.hoffmann1.bloom.title"), detail: tx(ctx, "step.v60.hoffmann1.bloom.detail", { pulse, temp }) }, 0, pulse, { motion: "swirl" }),
      ...pourSeries(
        [45, 70, 90, 110],
        [pulse * 2, pulse * 3, pulse * 4, w],
        pulse,
        (n) => tx(ctx, "step.pulse.title", { n }),
        (_, g, to) => tx(ctx, "step.v60.hoffmann1.pulse.detail", { g, to }),
        1,
      ),
      act({ at: "2:00", title: tx(ctx, "step.v60.hoffmann1.swirl.title"), detail: tx(ctx, "step.v60.hoffmann1.swirl.detail", { t, stall }) }, "swirl", "swirl"),
    ];
  }
  if (mode === "iced") {
    const ice = ctx.bypassG ?? Math.round(w * 0.67);
    return [
      prep(ctx, "step.v60.iced.prep", { ice }),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.iced.bloom.title"), detail: tx(ctx, "step.v60.iced.bloom.detail", { bloom }) }, 0, bloom),
      pourStep({ at: "0:45", title: tx(ctx, "step.v60.iced.pour.title"), detail: tx(ctx, "step.v60.iced.pour.detail", { w, temp, t }) }, bloom, w),
      act({ at: t, title: tx(ctx, "step.v60.iced.serve.title"), detail: tx(ctx, "step.v60.iced.serve.detail") }, "serve"),
    ];
  }
  if (mode === "peng") {
    const cool = ctx.finishC ?? 80;
    return [
      prep(ctx, "step.v60.peng.prep", { cool }),
      bloomStep({ at: "0:00", title: tx(ctx, "step.v60.peng.bloom.title"), detail: tx(ctx, "step.v60.peng.bloom.detail", { g: Math.round(w * (30 / 210)), temp }) }, 0, Math.round(w * (30 / 210))),
      pourStep({ at: "0:30", title: tx(ctx, "step.v60.peng.mid.title"), detail: tx(ctx, "step.v60.peng.mid.detail", { g: Math.round(w * (120 / 210)), temp }) }, Math.round(w * (30 / 210)), Math.round(w * (120 / 210))),
      pourStep({ at: "1:10", title: tx(ctx, "step.v60.peng.last.title"), detail: tx(ctx, "step.v60.peng.last.detail", { w, cool }) }, Math.round(w * (120 / 210)), w),
      { at: t, title: tx(ctx, "step.v60.peng.serve.title"), detail: tx(ctx, "step.v60.peng.serve.detail", { t, stall }) },
    ];
  }
  return [
    prep(ctx, "step.v60.hoffmann.prep"),
    bloomStep(
      {
        at: "0:00",
        title: tx(ctx, "step.v60.hoffmann.bloom.title"),
        detail: tx(ctx, "step.v60.hoffmann.bloom.detail", {
          bloom,
          bloomNote: tx(ctx, ctx.gassy ? "step.v60.hoffmann.bloom.gassy" : "step.v60.hoffmann.bloom.rested"),
          wait: tx(ctx, ctx.gassy ? "step.v60.hoffmann.bloom.waitGassy" : "step.v60.hoffmann.bloom.waitRested"),
        }),
      },
      0,
      bloom,
      { motion: "swirl" },
    ),
    pourStep({ at: "0:45", title: tx(ctx, "step.v60.hoffmann.main.title"), detail: tx(ctx, "step.v60.hoffmann.main.detail", { pour60, w, temp }) }, bloom, pour60, { endS: 75, motion: "spiral" }),
    pourStep({ at: "1:15", title: tx(ctx, "step.v60.hoffmann.finish.title"), detail: tx(ctx, "step.v60.hoffmann.finish.detail", { w, stall }) }, pour60, w, { endS: 105 }),
    act({ at: "1:45", title: tx(ctx, "step.v60.hoffmann.stir.title"), detail: tx(ctx, "step.v60.hoffmann.stir.detail", { t }) }, "stir", "stir-ns-ew"),
  ];
}

function aeroSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  const mode = ctx.technique ?? (ctx.bypassG ? "stanica" : "pop");
  const bypass = ctx.bypassG ?? 0;
  if (mode === "standard") {
    // AeroPress "Signature Brew": stir ~3 s right after the pour, plunger in for a vacuum, wait 60 s, press gently until the hiss.
    // The stir follows the pour (at <= 8 g/s so the pour stays kettle-possible), the plunger goes in 5 s later, the press is 65 s after the stir.
    const stirS = Math.max(10, Math.ceil(ctx.waterG / 8));
    return [
      prep(ctx, "step.aero.standard.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.standard.pour.title"), detail: tx(ctx, "step.aero.standard.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: clock(stirS), title: tx(ctx, "step.aero.standard.stir.title"), detail: tx(ctx, "step.aero.standard.stir.detail") }, "stir", "stir-ns-ew"),
      { at: clock(stirS + 5), title: tx(ctx, "step.aero.standard.vacuum.title"), detail: tx(ctx, "step.aero.standard.vacuum.detail") },
      act({ at: clock(stirS + 65), title: tx(ctx, "step.aero.standard.press.title"), detail: tx(ctx, "step.aero.standard.press.detail") }, "press", "press"),
    ];
  }
  if (mode === "classic") {
    return [
      prep(ctx, "step.aero.classic.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.classic.pour.title"), detail: tx(ctx, "step.aero.classic.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "0:40", title: tx(ctx, "step.aero.classic.stir.title"), detail: tx(ctx, "step.aero.classic.stir.detail") }, "stir", "stir-ns-ew"),
      act({ at: "1:00", title: tx(ctx, "step.aero.classic.press.title"), detail: tx(ctx, "step.aero.classic.press.detail", { t }) }, "press", "press"),
      ...(bypass > 0
        ? [pourStep({ at: t, title: tx(ctx, "step.aero.classic.dilute.title"), detail: tx(ctx, "step.aero.classic.dilute.detail", { bypass, total: ctx.waterG + bypass }) }, 0, bypass)]
        : []),
    ];
  }
  if (mode === "pop") {
    return [
      prep(ctx, "step.aero.pop.prep", { bypass, cool: ctx.finishC ?? 50 }),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.pop.brew.title"), detail: tx(ctx, "step.aero.pop.brew.detail", { coffee: ctx.coffeeG, water: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "0:25", title: tx(ctx, "step.aero.pop.stir.title"), detail: tx(ctx, "step.aero.pop.stir.detail") }, "stir", "stir-ns-ew"),
      act({ at: "0:50", title: tx(ctx, "step.aero.pop.press.title"), detail: tx(ctx, "step.aero.pop.press.detail", { t }) }, "press", "press"),
    ];
  }
  if (mode === "merikanto") {
    return [
      prep(ctx, "step.aero.merikanto.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.aero.merikanto.bloom.title"), detail: tx(ctx, "step.aero.merikanto.bloom.detail", { g: Math.round(ctx.waterG * 0.25), temp }) }, 0, Math.round(ctx.waterG * 0.25)),
      pourStep({ at: "0:15", title: tx(ctx, "step.aero.merikanto.fill.title"), detail: tx(ctx, "step.aero.merikanto.fill.detail", { w: ctx.waterG, temp }) }, Math.round(ctx.waterG * 0.25), ctx.waterG),
      act({ at: "1:40", title: tx(ctx, "step.aero.merikanto.press.title"), detail: tx(ctx, "step.aero.merikanto.press.detail") }, "press", "press"),
    ];
  }
  if (mode === "tay") {
    const extra = Math.max(1, Math.round(ctx.coffeeG * (2 / 18)));
    const firstDose = ctx.coffeeG - extra;
    const room = Math.round((bypass || 55) * 0.5);
    const hot = (bypass || 55) - room;
    return [
      prep(ctx, "step.aero.tay.prep", { first: firstDose, extra, room, hot }),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.tay.pour.title"), detail: tx(ctx, "step.aero.tay.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "0:30", title: tx(ctx, "step.aero.tay.stir.title"), detail: tx(ctx, "step.aero.tay.stir.detail") }, "stir"),
      { at: "0:45", title: tx(ctx, "step.aero.tay.charge.title"), detail: tx(ctx, "step.aero.tay.charge.detail", { extra }) },
      act({ at: "1:35", title: tx(ctx, "step.aero.tay.press.title"), detail: tx(ctx, "step.aero.tay.press.detail") }, "press", "press"),
      pourStep({ at: "2:05", title: tx(ctx, "step.aero.tay.bypass.title"), detail: tx(ctx, "step.aero.tay.bypass.detail", { room, hot, total: room + hot, temp }) }, 0, room + hot),
    ];
  }
  if (mode === "little") {
    return [
      prep(ctx, "step.aero.little.prep", { bypass, hot: ctx.finishC ?? 90 }),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.little.pour.title"), detail: tx(ctx, "step.aero.little.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "1:30", title: tx(ctx, "step.aero.little.flip.title"), detail: tx(ctx, "step.aero.little.flip.detail") }, "flip", "flip"),
      act({ at: "1:40", title: tx(ctx, "step.aero.little.press.title"), detail: tx(ctx, "step.aero.little.press.detail", { t }) }, "press", "press"),
      pourStep({ at: t, title: tx(ctx, "step.aero.little.bypass.title"), detail: tx(ctx, "step.aero.little.bypass.detail", { bypass, hot: ctx.finishC ?? 90 }) }, 0, bypass),
    ];
  }
  if (mode === "wendelien") {
    return [
      prep(ctx, "step.aero.wendelien.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.aero.wendelien.pour.title"), detail: tx(ctx, "step.aero.wendelien.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG, { endS: 10 }),
      act({ at: "0:40", title: tx(ctx, "step.aero.wendelien.press.title"), detail: tx(ctx, "step.aero.wendelien.press.detail") }, "press", "press"),
      pourStep({ at: "1:00", title: tx(ctx, "step.aero.wendelien.bypass.title"), detail: tx(ctx, "step.aero.wendelien.bypass.detail", { bypass }) }, 0, bypass),
    ];
  }
  return [
    prep(ctx, "step.aero.stanica.prep"),
    bloomStep({ at: "0:00", title: tx(ctx, "step.aero.stanica.bloom.title"), detail: tx(ctx, "step.aero.stanica.bloom.detail", { coffee: ctx.coffeeG, half: Math.round(ctx.waterG / 2), temp }) }, 0, Math.round(ctx.waterG / 2)),
    pourStep({ at: "0:30", title: tx(ctx, "step.aero.stanica.fill.title"), detail: tx(ctx, "step.aero.stanica.fill.detail", { w: ctx.waterG }) }, Math.round(ctx.waterG / 2), ctx.waterG, { motion: "stir-ns-ew" }),
    act({ at: "1:20", title: tx(ctx, "step.aero.stanica.cap.title"), detail: tx(ctx, "step.aero.stanica.cap.detail") }, "close"),
    act({ at: "1:30", title: tx(ctx, "step.aero.stanica.flip.title"), detail: tx(ctx, "step.aero.stanica.flip.detail") }, "flip", "flip"),
    act({ at: "1:35", title: tx(ctx, "step.aero.stanica.press.title"), detail: tx(ctx, "step.aero.stanica.press.detail") + (bypass > 0 ? "" : tx(ctx, "step.aero.stanica.press.serve")) }, "press", "press"),
    ...(bypass > 0
      ? [pourStep({ at: t, title: tx(ctx, "step.aero.stanica.bypass.title"), detail: tx(ctx, "step.aero.stanica.bypass.detail", { bypass, total: ctx.waterG + bypass }) }, 0, bypass)]
      : []),
  ];
}

function frenchSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  if (ctx.technique === "wendelboe") {
    const half = Math.round(ctx.waterG / 2);
    return [
      prep(ctx, "step.french.wendelboe.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.french.wendelboe.half.title"), detail: tx(ctx, "step.french.wendelboe.half.detail", { half, temp }) }, 0, half),
      pourStep({ at: "0:30", title: tx(ctx, "step.french.wendelboe.top.title"), detail: tx(ctx, "step.french.wendelboe.top.detail", { w: ctx.waterG }) }, half, ctx.waterG),
      act({ at: "4:30", title: tx(ctx, "step.french.wendelboe.skim.title"), detail: tx(ctx, "step.french.wendelboe.skim.detail") }, "stir", "skim"),
      act({ at: "5:00", title: tx(ctx, "step.french.wendelboe.press.title"), detail: tx(ctx, "step.french.wendelboe.press.detail", { t }) }, "press", "press"),
    ];
  }
  if (ctx.technique === "standard") {
    return [
      prep(ctx, "step.french.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.french.standard.pour.title"), detail: tx(ctx, "step.french.standard.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "4:00", title: tx(ctx, "step.french.standard.press.title"), detail: tx(ctx, "step.french.standard.press.detail") }, "press", "press"),
    ];
  }
  const classic = ctx.technique === "classic" || ctx.roastStyle === "dark";
  return [
    prep(ctx, "step.french.prep"),
    pourStep({ at: "0:00", title: tx(ctx, "step.french.pour.title"), detail: tx(ctx, "step.french.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
    act({ at: classic ? "3:30" : "4:00", title: tx(ctx, "step.french.break.title"), detail: tx(ctx, "step.french.break.detail") }, "stir", "break"),
    classic
      ? act({ at: "4:00", title: tx(ctx, "step.french.classic.title"), detail: tx(ctx, "step.french.classic.detail") }, "press", "press")
      : act({ at: "9:00–10:00", title: tx(ctx, "step.french.settle.title"), detail: tx(ctx, "step.french.settle.detail") }, "press", "press"),
  ];
}

function kalitaSteps(ctx: BrewStepCtx, bloom: number, temp: string, t: string, stall: string): BrewStep[] {
  const w = ctx.waterG;
  // Kalita's own method: bloom ~3x the dose (60 g on 20 g), 30-45 s, then the rest in circular increments. No stir.
  if (ctx.technique === "standard") {
    return standardPourSteps(ctx, prep(ctx, "step.kalita.wave.prep"), temp, t, stall, { bloom: Math.round(ctx.coffeeG * 3) });
  }
  if (ctx.technique === "april") {
    const half = Math.round(w / 2);
    const ring = Math.round(half * 0.3);
    return [
      prep(ctx, "step.kalita.april.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.kalita.april.p1.title"), detail: tx(ctx, "step.kalita.april.p1.detail", { ring, half, temp }) }, 0, half),
      pourStep({ at: "0:35", title: tx(ctx, "step.kalita.april.p2.title"), detail: tx(ctx, "step.kalita.april.p2.detail", { ring, w }) }, half, w),
      { at: t, title: tx(ctx, "step.kalita.april.draw.title"), detail: tx(ctx, "step.kalita.april.draw.detail", { t, stall }) },
    ];
  }
  if (ctx.technique === "wendelboe") {
    const first = Math.max(bloom, Math.round(ctx.coffeeG * 2));
    return [
      prep(ctx, "step.kalita.wendelboe.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.kalita.wendelboe.bloom.title"), detail: tx(ctx, "step.kalita.wendelboe.bloom.detail", { first, temp }) }, 0, first),
      pourStep({ at: "0:30", title: tx(ctx, "step.kalita.wendelboe.mid.title"), detail: tx(ctx, "step.kalita.wendelboe.mid.detail", { first, w }) }, first, w, { endS: 135 }),
      { at: t, title: tx(ctx, "step.kalita.wendelboe.draw.title"), detail: tx(ctx, "step.kalita.wendelboe.draw.detail", { t, stall }) },
    ];
  }
  if (ctx.technique === "mccarthy") {
    return [
      prep(ctx, "step.kalita.mccarthy.prep"),
      bloomStep({ at: "0:00", title: tx(ctx, "step.kalita.mccarthy.bloom.title"), detail: tx(ctx, "step.kalita.mccarthy.bloom.detail", { bloom, temp }) }, 0, bloom),
      pourStep({ at: "0:45", title: tx(ctx, "step.kalita.mccarthy.col.title"), detail: tx(ctx, "step.kalita.mccarthy.col.detail", { w: ctx.waterG }) }, bloom, w, { motion: "center" }),
      { at: t, title: tx(ctx, "step.kalita.mccarthy.draw.title"), detail: tx(ctx, "step.kalita.mccarthy.draw.detail", { t, stall }) },
    ];
  }
  // ~50 g centre pulses, spaced to finish pouring well before the drawdown target.
  const pulses = Math.max(2, Math.min(6, Math.round((w - bloom) / 50)));
  const every = Math.max(15, Math.min(30, Math.round((ctx.timeS - 75) / pulses / 5) * 5));
  return [
    prep(ctx, "step.kalita.wave.prep"),
    bloomStep({ at: "0:00", title: tx(ctx, "step.kalita.wave.bloom.title"), detail: tx(ctx, "step.kalita.wave.bloom.detail", { bloom }) }, 0, bloom, { motion: "swirl" }),
    ...pourSeries(
      Array.from({ length: pulses }, (_, i) => 45 + i * every),
      evenTargets(bloom, w, pulses),
      bloom,
      (n) => tx(ctx, "step.pulse.title", { n }),
      (i, g, to) => tx(ctx, i === 0 ? "step.kalita.wave.pulse.first" : "step.kalita.wave.pulse.detail", { g, to }),
      1,
      { motion: "center" },
    ),
    { at: t, title: tx(ctx, "step.kalita.wave.draw.title"), detail: tx(ctx, "step.kalita.wave.draw.detail", { t, stall }) },
  ];
}

/**
 * Standard pour-over structure shared by every Everyday pour-over: one bloom, a pour to 60%, a pour to the full
 * water, no stirring. The step structure follows the brewer's own guide (Hario, Kalita, CHEMEX); the amounts
 * come from the coffee-tuned dose and water. Where a guide gives no bloom size, ~2x dose (3x when gassy) is a Kaffe heuristic.
 */
function standardPourSteps(
  ctx: BrewStepCtx,
  prepStep: BrewStep,
  temp: string,
  t: string,
  stall: string,
  opts: { bloom?: number; waitS?: number } = {},
): BrewStep[] {
  const w = ctx.waterG;
  const bloom = opts.bloom ?? Math.round(ctx.coffeeG * (ctx.gassy ? 3 : 2));
  const waitS = opts.waitS ?? 45;
  const pour60 = Math.round(w * 0.6);
  return [
    prepStep,
    bloomStep({ at: "0:00", title: tx(ctx, "step.daily.bloom.title"), detail: tx(ctx, "step.daily.bloom.detail", { bloom, wait: waitS }) }, 0, bloom),
    pourStep({ at: clock(waitS), title: tx(ctx, "step.daily.main.title"), detail: tx(ctx, "step.daily.main.detail", { pour60, temp }) }, bloom, pour60, { motion: "spiral" }),
    pourStep({ at: clock(waitS + 30), title: tx(ctx, "step.daily.finish.title"), detail: tx(ctx, "step.daily.finish.detail", { w, t, stall }) }, pour60, w),
  ];
}

function origamiSteps(ctx: BrewStepCtx, temp: string, t: string, stall: string): BrewStep[] {
  const w = ctx.waterG;
  if (ctx.technique === "daily") return standardPourSteps(ctx, prep(ctx, "step.daily.prep", { brewer: "Origami" }), temp, t, stall);
  if (ctx.technique === "du") {
    return [
      prep(ctx, "step.origami.du.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.origami.du.p1.title"), detail: tx(ctx, "step.origami.du.p1.detail", { g: Math.round(w * (60 / 240)), temp }) }, 0, Math.round(w * (60 / 240)), { motion: "spiral" }),
      pourStep({ at: "0:18", title: tx(ctx, "step.origami.du.p2.title"), detail: tx(ctx, "step.origami.du.p2.detail", { g: Math.round(w * (140 / 240)) }) }, Math.round(w * (60 / 240)), Math.round(w * (140 / 240))),
      pourStep({ at: "0:56", title: tx(ctx, "step.origami.du.p3.title"), detail: tx(ctx, "step.origami.du.p3.detail", { w, t, stall }) }, Math.round(w * (140 / 240)), w),
    ];
  }
  const pulse = Math.round(w / 5);
  return [
    prep(ctx, "step.origami.medina.prep"),
    pourStep({ at: "0:00", title: tx(ctx, "step.origami.medina.p1.title"), detail: tx(ctx, "step.origami.medina.p1.detail", { pulse, temp }) }, 0, pulse, { motion: "spiral" }),
    ...pourSeries(
      [30, 60, 90, 120],
      evenTargets(pulse, w, 4),
      pulse,
      (n) => tx(ctx, "step.pulse.title", { n }),
      (_, g, to) => tx(ctx, "step.origami.medina.later.detail", { g, to }),
      2,
      { motion: "spiral" },
    ),
    { at: t, title: tx(ctx, "step.origami.medina.draw.title"), detail: tx(ctx, "step.origami.medina.draw.detail", { t }) },
  ];
}

function oreaSteps(ctx: BrewStepCtx, temp: string, t: string, stall: string): BrewStep[] {
  const w = ctx.waterG;
  if (ctx.technique === "daily") return standardPourSteps(ctx, prep(ctx, "step.daily.prep", { brewer: "OREA" }), temp, t, stall);
  if (ctx.technique === "hsu") {
    const pulse = Math.round(w / 4);
    const cool = ctx.startC ?? 70;
    return [
      prep(ctx, "step.orea.hsu.prep", { cool }),
      pourStep({ at: "0:00", title: tx(ctx, "step.orea.hsu.p1.title"), detail: tx(ctx, "step.orea.hsu.p1.detail", { pulse, cool }) }, 0, pulse),
      ...pourSeries(
        [30, 60, 90],
        evenTargets(pulse, w, 3),
        pulse,
        (n) => tx(ctx, "step.orea.hsu.hot.title", { n }),
        (i, g, to) => tx(ctx, i === 0 ? "step.orea.hsu.hot.first" : "step.orea.hsu.hot.detail", { g, to, temp }),
        2,
      ),
      { at: t, title: tx(ctx, "step.orea.hsu.draw.title"), detail: tx(ctx, "step.orea.hsu.draw.detail", { t, stall }) },
    ];
  }
  return [
    prep(ctx, "step.orea.wolfl.prep"),
    bloomStep({ at: "0:00", title: tx(ctx, "step.orea.wolfl.bloom.title"), detail: tx(ctx, "step.orea.wolfl.bloom.detail", { g: Math.round(w * (60 / 270)) }) }, 0, Math.round(w * (60 / 270))),
    pourStep({ at: "0:40", title: tx(ctx, "step.orea.wolfl.second.title"), detail: tx(ctx, "step.orea.wolfl.second.detail", { g: Math.round(w * (120 / 270)) }) }, Math.round(w * (60 / 270)), Math.round(w * (120 / 270))),
    pourStep({ at: "1:20", title: tx(ctx, "step.orea.wolfl.third.title"), detail: tx(ctx, "step.orea.wolfl.third.detail", { g: Math.round(w * (170 / 270)) }) }, Math.round(w * (120 / 270)), Math.round(w * (170 / 270))),
    pourStep({ at: "2:00", title: tx(ctx, "step.orea.wolfl.finish.title"), detail: tx(ctx, "step.orea.wolfl.finish.detail", { w, t, stall }) }, Math.round(w * (170 / 270)), w),
  ];
}

function cleverSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  if (ctx.technique === "gina") {
    const cool = ctx.startC ?? 80;
    const w = ctx.waterG;
    return [
      prep(ctx, "step.clever.gina.prep", { cool }),
      pourStep({ at: "0:00", title: tx(ctx, "step.clever.gina.i1.title"), detail: tx(ctx, "step.clever.gina.i1.detail", { g: Math.round(w * (50 / 220)), cool }) }, 0, Math.round(w * (50 / 220))),
      pourStep({ at: "0:45", title: tx(ctx, "step.clever.gina.drip.title"), detail: tx(ctx, "step.clever.gina.drip.detail", { g: Math.round(w * (150 / 220)), temp }) }, Math.round(w * (50 / 220)), Math.round(w * (150 / 220))),
      pourStep({ at: "1:45", title: tx(ctx, "step.clever.gina.i2.title"), detail: tx(ctx, "step.clever.gina.i2.detail", { w, finish: ctx.finishC ?? 80 }) }, Math.round(w * (150 / 220)), w),
      act({ at: "2:30", title: tx(ctx, "step.clever.gina.drain.title"), detail: tx(ctx, "step.clever.gina.drain.detail", { t }) }, "open"),
    ];
  }
  if (ctx.technique === "standard") {
    return [
      prep(ctx, "step.clever.steep.prep"),
      pourStep({ at: "0:00", title: tx(ctx, "step.clever.standard.fill.title"), detail: tx(ctx, "step.clever.standard.fill.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
      act({ at: "3:00", title: tx(ctx, "step.clever.steep.drain.title"), detail: tx(ctx, "step.clever.steep.drain.detail", { t }) }, "open"),
    ];
  }
  const short = ctx.technique === "short";
  return [
    prep(ctx, "step.clever.steep.prep"),
    pourStep({ at: "0:00", title: tx(ctx, "step.clever.steep.fill.title"), detail: tx(ctx, "step.clever.steep.fill.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
    { at: short ? "1:00" : "2:00", title: tx(ctx, "step.clever.steep.stir.title"), detail: tx(ctx, short ? "step.clever.steep.stir.short" : "step.clever.steep.stir.long") },
    act({ at: short ? "1:15" : "2:15", title: tx(ctx, "step.clever.steep.drain.title"), detail: tx(ctx, "step.clever.steep.drain.detail", { t }) }, "open"),
  ];
}

function espressoSteps(ctx: BrewStepCtx, temp: string): BrewStep[] {
  const mode = ctx.technique ?? "adaptive-light";
  const yieldG = ctx.waterG;
  const ratio = formatRatio(ctx.waterG / ctx.coffeeG);
  const time = Math.round(ctx.timeS);
  const flow = tx(ctx, "step.espresso.flow");
  const prep = tx(ctx, "step.espresso.prepBase", {
    coffee: ctx.coffeeG,
    temp,
    flow,
    grind: tx(ctx, `step.grind.${ctx.grind}` as RecipeKey),
  });

  if (mode === "standard") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.standard.setup", { prep, ratio, time }) },
      { at: "0:00", title: tx(ctx, "step.espresso.standard.pull.title"), detail: tx(ctx, "step.espresso.standard.pull.detail") },
      { at: `${time} s`, title: tx(ctx, "step.espresso.standard.stop.title"), detail: tx(ctx, "step.espresso.standard.stop.detail", { yieldG, time }) },
    ];
  }
  if (mode === "blooming") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.blooming.setup", { prep, ratio, yieldG, time }) },
      { at: "0:00", title: tx(ctx, "step.espresso.blooming.fill.title"), detail: tx(ctx, "step.espresso.blooming.fill.detail") },
      { at: "0:12", title: tx(ctx, "step.espresso.blooming.bloom.title"), detail: tx(ctx, "step.espresso.blooming.bloom.detail") },
      { at: "0:42", title: tx(ctx, "step.espresso.blooming.ramp.title"), detail: tx(ctx, "step.espresso.blooming.ramp.detail") },
      { at: "0:50", title: tx(ctx, "step.espresso.blooming.decline.title"), detail: tx(ctx, "step.espresso.blooming.decline.detail", { yieldG }) },
    ];
  }
  if (mode === "extractamundo") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.turbo.setup", { prep, ratio }) },
      { at: "0:00", title: tx(ctx, "step.espresso.turbo.fill.title"), detail: tx(ctx, "step.espresso.turbo.fill.detail") },
      { at: "0:05", title: tx(ctx, "step.espresso.turbo.soak.title"), detail: tx(ctx, "step.espresso.turbo.soak.detail") },
      { at: "0:08", title: tx(ctx, "step.espresso.turbo.extract.title"), detail: tx(ctx, "step.espresso.turbo.extract.detail") },
      { at: "0:18", title: tx(ctx, "step.espresso.turbo.cut.title"), detail: tx(ctx, "step.espresso.turbo.cut.detail", { yieldG }) },
    ];
  }
  if (mode === "lhl") {
    const mid = Math.round(yieldG * 0.83);
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.lhl.setup", { prep, coffee: ctx.coffeeG, yieldG, ratio }) },
      { at: "0:00", title: tx(ctx, "step.espresso.lhl.low.title"), detail: tx(ctx, "step.espresso.lhl.low.detail") },
      { at: "0:04", title: tx(ctx, "step.espresso.lhl.high.title"), detail: tx(ctx, "step.espresso.lhl.high.detail", { mid }) },
      { at: "0:16", title: tx(ctx, "step.espresso.lhl.low2.title"), detail: tx(ctx, "step.espresso.lhl.low2.detail", { yieldG, time, rest: yieldG - mid, sec: Math.max(1, time - 16) }) },
      { at: at(ctx, "step.at.taste"), title: tx(ctx, "step.espresso.lhl.dial.title"), detail: tx(ctx, "step.espresso.lhl.dial.detail") },
    ];
  }
  if (mode === "londinium") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.lever.setup", { prep, ratio, time }) },
      { at: "0:00", title: tx(ctx, "step.espresso.lever.fill.title"), detail: tx(ctx, "step.espresso.lever.fill.detail") },
      { at: "~0:04", title: tx(ctx, "step.espresso.lever.soak.title"), detail: tx(ctx, "step.espresso.lever.soak.detail") },
      { at: "~0:08", title: tx(ctx, "step.espresso.lever.rise.title"), detail: tx(ctx, "step.espresso.lever.rise.detail") },
      { at: "~0:14", title: tx(ctx, "step.espresso.lever.decline.title"), detail: tx(ctx, "step.espresso.lever.decline.detail", { yieldG }) },
    ];
  }
  if (mode === "adaptive-dark") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.dark.setup", { prep, ratio, time }) },
      { at: "0:00", title: tx(ctx, "step.espresso.dark.fill.title"), detail: tx(ctx, "step.espresso.dark.fill.detail") },
      { at: "0:08", title: tx(ctx, "step.espresso.dark.hold.title"), detail: tx(ctx, "step.espresso.dark.hold.detail") },
      { at: "0:16", title: tx(ctx, "step.espresso.dark.tail.title"), detail: tx(ctx, "step.espresso.dark.tail.detail", { yieldG }) },
      { at: at(ctx, "step.at.taste"), title: tx(ctx, "step.espresso.dark.dial.title"), detail: tx(ctx, "step.espresso.dark.dial.detail") },
    ];
  }
  if (mode === "stock") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.stock.setup", { prep, ratio }) },
      { at: "0:00", title: tx(ctx, "step.espresso.stock.pre.title"), detail: tx(ctx, "step.espresso.stock.pre.detail") },
      { at: "0:05", title: tx(ctx, "step.espresso.stock.nine.title"), detail: tx(ctx, "step.espresso.stock.nine.detail") },
      { at: "0:27", title: tx(ctx, "step.espresso.stock.cut.title"), detail: tx(ctx, "step.espresso.stock.cut.detail", { yieldG, time }) },
    ];
  }
  if (mode === "allonge") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.allonge.setup", { prep }) },
      { at: "0:00", title: tx(ctx, "step.espresso.allonge.flow.title"), detail: tx(ctx, "step.espresso.allonge.flow.detail", { yieldG, time, rate: Math.round((yieldG / time) * 10) / 10 }) },
      { at: `${time} s`, title: tx(ctx, "step.espresso.allonge.stop.title"), detail: tx(ctx, "step.espresso.allonge.stop.detail", { yieldG, time }) },
    ];
  }
  if (mode === "filter") {
    return [
      { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.filter.setup", { prep }) },
      { at: "0:00", title: tx(ctx, "step.espresso.filter.fill.title"), detail: tx(ctx, "step.espresso.filter.fill.detail") },
      { at: "0:15", title: tx(ctx, "step.espresso.filter.pull.title"), detail: tx(ctx, "step.espresso.filter.pull.detail", { yieldG, time }) },
      pourStep({ at: clock(time), title: tx(ctx, "step.espresso.filter.cut.title"), detail: tx(ctx, "step.espresso.filter.cut.detail", { bypass: ctx.bypassG ?? 230, temp }) }, 0, ctx.bypassG ?? 230),
    ];
  }
  return [
    { at: at(ctx, "step.at.prep"), title: tx(ctx, "step.espresso.setup.title"), detail: tx(ctx, "step.espresso.light.setup", { prep, ratio, time }) },
    { at: "0:00", title: tx(ctx, "step.espresso.light.fill.title"), detail: tx(ctx, "step.espresso.light.fill.detail") },
    { at: "0:08", title: tx(ctx, "step.espresso.light.soak.title"), detail: tx(ctx, "step.espresso.light.soak.detail") },
    { at: "0:18", title: tx(ctx, "step.espresso.light.rise.title"), detail: tx(ctx, "step.espresso.light.rise.detail") },
    { at: "0:24", title: tx(ctx, "step.espresso.light.tail.title"), detail: tx(ctx, "step.espresso.light.tail.detail", { yieldG }) },
    { at: at(ctx, "step.at.taste"), title: tx(ctx, "step.espresso.light.dial.title"), detail: tx(ctx, "step.espresso.light.dial.detail") },
  ];
}

/** Cold brew runs for hours: "16 h" on the card instead of "960:00". */
function hoursLabel(sec: number): string {
  const h = Math.round((sec / 3600) * 10) / 10;
  return `${h} h`;
}

/** Seconds to fill the Kyoto tower with ice and water before the drip valve opens (Kaffe heuristic). */
const KYOTO_LOAD_S = 120;

function coldSteps(ctx: BrewStepCtx): BrewStep[] {
  if (ctx.technique === "kyoto") {
    return [
      prep(ctx, "step.cold.kyoto.prep", { coffee: ctx.coffeeG }),
      pourStep({ at: "0:00", title: tx(ctx, "step.cold.kyoto.load.title"), detail: tx(ctx, "step.cold.kyoto.load.detail", { w: ctx.waterG, ice: Math.round(ctx.waterG * (2 / 3)) }) }, 0, ctx.waterG, { endS: KYOTO_LOAD_S }),
      act({ at: clock(KYOTO_LOAD_S), title: tx(ctx, "step.cold.kyoto.open.title"), detail: tx(ctx, "step.cold.kyoto.open.detail") }, "open"),
      { at: clock(KYOTO_LOAD_S + 5), title: tx(ctx, "step.cold.kyoto.drip.title"), detail: tx(ctx, "step.cold.kyoto.drip.detail", { h: hoursLabel(ctx.timeS) }) },
      { at: at(ctx, "step.at.filter"), title: tx(ctx, "step.cold.kyoto.serve.title"), detail: tx(ctx, "step.cold.kyoto.serve.detail") },
    ];
  }
  const concentrate = ctx.technique === "concentrate";
  return [
    prep(ctx, "step.cold.prep", { coffee: ctx.coffeeG }),
    pourStep({ at: "0:00", title: tx(ctx, "step.cold.fill.title"), detail: tx(ctx, "step.cold.fill.detail", { w: ctx.waterG }) }, 0, ctx.waterG),
    { at: hoursLabel(ctx.timeS), title: tx(ctx, "step.cold.fridge.title"), detail: tx(ctx, "step.cold.fridge.detail", { h: hoursLabel(ctx.timeS) }) },
    {
      at: at(ctx, "step.at.filter"),
      title: tx(ctx, concentrate ? "step.cold.dilute.title" : "step.cold.decant.title"),
      detail: tx(ctx, concentrate ? "step.cold.dilute.detail" : "step.cold.decant.detail"),
      motion: "decant",
    },
  ];
}

function siphonSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  const w = ctx.waterG;
  if (ctx.technique === "bluebottle") {
    return [
      prep(ctx, "step.siphon.prep", { w }),
      { at: "0:00", title: tx(ctx, "step.siphon.bb.rise.title"), detail: tx(ctx, "step.siphon.bb.rise.detail", { temp }) },
      { at: "0:40", title: tx(ctx, "step.siphon.bb.add.title"), detail: tx(ctx, "step.siphon.bb.add.detail", { coffee: ctx.coffeeG }) },
      act({ at: "1:50", title: tx(ctx, "step.siphon.bb.off.title"), detail: tx(ctx, "step.siphon.bb.off.detail") }, "remove"),
      { at: t, title: tx(ctx, "step.siphon.draw.title"), detail: tx(ctx, "step.siphon.draw.detail", { t }) },
    ];
  }
  return [
    prep(ctx, "step.siphon.prep", { w }),
    { at: "0:00", title: tx(ctx, "step.siphon.sprudge.add.title"), detail: tx(ctx, "step.siphon.sprudge.add.detail", { coffee: ctx.coffeeG, temp }) },
    act({ at: "0:30", title: tx(ctx, "step.siphon.sprudge.stir.title"), detail: tx(ctx, "step.siphon.sprudge.stir.detail") }, "stir", "stir-round"),
    act({ at: "2:00", title: tx(ctx, "step.siphon.sprudge.off.title"), detail: tx(ctx, "step.siphon.sprudge.off.detail") }, "remove"),
    { at: t, title: tx(ctx, "step.siphon.draw.title"), detail: tx(ctx, "step.siphon.draw.detail", { t }) },
  ];
}

function phinSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  const w = ctx.waterG;
  const bloom = Math.round(w * 0.3);
  const cup = Math.max(0, Math.round(w - 2 * ctx.coffeeG));
  return [
    prep(ctx, "step.phin.prep", { temp }),
    bloomStep({ at: "0:00", title: tx(ctx, "step.phin.bloom.title"), detail: tx(ctx, "step.phin.bloom.detail", { g: bloom }) }, 0, bloom),
    pourStep({ at: "0:45", title: tx(ctx, "step.phin.pour.title"), detail: tx(ctx, "step.phin.pour.detail", { w }) }, bloom, w, { motion: "spiral" }),
    { at: "2:00", title: tx(ctx, "step.phin.drip.title"), detail: tx(ctx, "step.phin.drip.detail") },
    { at: t, title: tx(ctx, "step.phin.done.title"), detail: tx(ctx, "step.phin.done.detail", { t, cup }) },
  ];
}

function batchSteps(ctx: BrewStepCtx, temp: string, t: string): BrewStep[] {
  const w = ctx.waterG;
  const gPerL = Math.round((ctx.coffeeG / w) * 1000);
  if (ctx.technique === "rao") {
    return [
      prep(ctx, "step.batch.rao.prep", { coffee: ctx.coffeeG, w }),
      { at: "0:00", title: tx(ctx, "step.batch.rao.start.title"), detail: tx(ctx, "step.batch.rao.start.detail", { temp }) },
      { at: t, title: tx(ctx, "step.batch.stir.title"), detail: tx(ctx, "step.batch.stir.detail", { t }), motion: "stir-round" },
    ];
  }
  if (ctx.technique === "wendelboe") {
    return [
      prep(ctx, "step.batch.wendelboe.prep", { coffee: ctx.coffeeG, w }),
      { at: "0:00", title: tx(ctx, "step.batch.wendelboe.start.title"), detail: tx(ctx, "step.batch.wendelboe.start.detail") },
      { at: t, title: tx(ctx, "step.batch.stir.title"), detail: tx(ctx, "step.batch.stir.detail", { t }), motion: "stir-round" },
    ];
  }
  return [
    prep(ctx, "step.batch.sca.prep", { coffee: ctx.coffeeG, w, gPerL }),
    { at: "0:00", title: tx(ctx, "step.batch.sca.start.title"), detail: tx(ctx, "step.batch.sca.start.detail", { temp }) },
    { at: t, title: tx(ctx, "step.batch.stir.title"), detail: tx(ctx, "step.batch.stir.detail", { t }), motion: "stir-round" },
  ];
}

/** True when the recipe already pours bypass water: a second pour that starts again from an empty scale. */
function hasBypassStep(ctx: BrewStepCtx, steps: BrewStep[]): boolean {
  if (ctx.method === "aeropress" && ctx.technique === "pop") return true; // the bypass is in the carafe from the prep
  const restarts = steps.filter((s) => (s.kind === "pour" || s.kind === "bloom") && s.fromG === 0 && (s.toG ?? 0) > 0);
  return restarts.length >= 2;
}

/** The closing "Top up" pour: `bypass` g onto an empty scale, `total` g of water counting the brew. */
function topUpStep(ctx: BrewStepCtx, steps: BrewStep[], bypass: number, total: number): BrewStep {
  const lastS = steps.reduce((m, st) => Math.max(m, stepSeconds(st.at) ?? 0), 0);
  return pourStep(
    {
      at: clock(Math.max(ctx.timeS, lastS)),
      title: tx(ctx, "step.topup.title"),
      detail: tx(ctx, "step.topup.detail", { bypass, total }),
    },
    0,
    bypass,
  );
}

/** Bypass water the recipe does not mention (the brewer's size forced a concentrate): a last pour to top up the cup. */
function withTopUp(ctx: BrewStepCtx, steps: BrewStep[]): BrewStep[] {
  const bypass = ctx.bypassG ?? 0;
  if (bypass <= 0 || !TOP_UP_METHODS.includes(ctx.method) || hasBypassStep(ctx, steps)) return steps;
  return [...steps, topUpStep(ctx, steps, bypass, ctx.waterG + bypass)];
}

export interface FitSavedStepsOpts {
  method: BrewMethod;
  /** Brew water before / after fitting the brewer. */
  oldWaterG: number;
  waterG: number;
  /** Bypass after fitting, and how much of it the fit added. */
  bypassG: number;
  addedBypassG: number;
  timeS: number;
  locale: Locale;
}

/** Swap standalone "250 g" / "250g" in a text for the new reading when the number is an old reading of the step. */
function swapGrams(text: string, map: Map<number, number>): string {
  return text.replace(/(?<![\d.,])(\d+)(\s?g)\b/g, (m, n: string, unit: string) => {
    const to = map.get(Number(n));
    return to == null ? m : `${to}${unit}`;
  });
}

/**
 * A saved recipe's steps for a brewer that forced a concentrate (or split rounds): the brew pours scale with the water,
 * the recipe's own bypass pour grows by what the fit added, and a recipe without one gets the "Top up" pour.
 */
export function fitSavedSteps(steps: BrewStep[], o: FitSavedStepsOpts): BrewStep[] {
  if (o.addedBypassG <= 0 && o.waterG === o.oldWaterG) return steps;
  const isPour = (s: BrewStep) => s.kind === "pour" || s.kind === "bloom";
  const firstPour = steps.findIndex(isPour);
  if (firstPour < 0) return steps;
  const restart = steps.findIndex((s, i) => i > firstPour && isPour(s) && s.fromG === 0 && (s.toG ?? 0) > 0);
  const brewEnd = restart < 0 ? steps.length : restart;
  const k = o.oldWaterG > 0 ? o.waterG / o.oldWaterG : 1;
  const retext = (s: BrewStep, map: Map<number, number>): BrewStep => ({
    ...s,
    title: swapGrams(s.title, map),
    detail: swapGrams(s.detail, map),
    ...(s.note ? { note: swapGrams(s.note, map) } : {}),
  });
  const out = steps.map((s, i) => {
    if (!isPour(s)) return s;
    const map = new Map<number, number>();
    let next = s;
    if (i < brewEnd) {
      const from = s.fromG != null ? Math.round(s.fromG * k) : undefined;
      const to = s.toG != null ? Math.round(s.toG * k) : undefined;
      if (s.fromG != null && from != null) map.set(s.fromG, from);
      if (s.toG != null && to != null) map.set(s.toG, to);
      next = { ...s, ...(from != null ? { fromG: from } : {}), ...(to != null ? { toG: to } : {}) };
    } else if (i === restart && o.addedBypassG > 0 && s.toG != null) {
      map.set(s.toG, s.toG + o.addedBypassG);
      next = { ...s, toG: s.toG + o.addedBypassG };
    } else return s;
    for (const [a, b] of [...map]) if (a === b) map.delete(a);
    return map.size ? retext(next, map) : next;
  });
  if (restart < 0 && o.addedBypassG > 0 && TOP_UP_METHODS.includes(o.method)) {
    const ctx = { locale: o.locale, method: o.method, timeS: o.timeS } as BrewStepCtx;
    out.push(topUpStep(ctx, out, o.addedBypassG, o.waterG + o.bypassG));
  }
  return out;
}

export function buildBrewSteps(ctx: BrewStepCtx): BrewStep[] {
  return finishSteps(ctx, finalizeSteps(ctx, withTopUp(ctx, buildRawSteps(ctx))));
}

/** Brewers with a size limit (brewerSizes.ts): a bypass from the limit is poured after the brew. */
const TOP_UP_METHODS: readonly BrewMethod[] = ["aeropress", "frenchpress", "clever", "switch", "siphon"];

const LIFT_METHODS: readonly BrewMethod[] = ["v60", "kalita", "origami", "orea", "chemex", "switch", "clever"];

/** The one-line "what to do" of the closing step, by brewer. */
function finishLine(ctx: BrewStepCtx, last: BrewStep): RecipeKey {
  switch (ctx.method) {
    case "chemex":
      return "step.finish.filter";
    case "clever":
      return "step.finish.clever";
    case "aeropress":
      return last.kind === "press" ? "step.finish.press" : "step.finish.stir";
    case "frenchpress":
      return "step.finish.press";
    case "espresso":
      return last.kind === "pour" ? "step.finish.serve" : "step.finish.shot";
    case "moka":
      return "step.finish.heat";
    case "siphon":
      return "step.finish.siphon";
    case "phin":
      return "step.finish.phin";
    case "batch":
      return "step.finish.carafe";
    case "coldbrew":
      return "step.finish.cold";
    case "cupping":
      return "step.finish.cup";
    default:
      return "step.finish.dripper";
  }
}

/** "5 h" for a long steep, else m:ss. */
function endClock(sec: number): string {
  return sec >= 3600 ? `${Math.round((sec / 3600) * 10) / 10} h` : clock(sec);
}

/**
 * Every recipe ends with exactly one "Finish" step, last in the list. If the recipe already closes with a lift, press,
 * serve or stop action, that step becomes the Finish (same time, same cue kind; its long text moves to `note`).
 * Otherwise a Finish is added at the end of the brew. Untimed closing cards ("Taste", "Decant"…) fold into the note.
 */
function finishSteps(ctx: BrewStepCtx, steps: BrewStep[]): BrewStep[] {
  let lastIdx = -1;
  let lastS = -1;
  steps.forEach((st, i) => {
    const s = stepSeconds(st.at);
    if (s != null && s >= lastS) {
      lastS = s;
      lastIdx = i;
    }
  });
  if (lastIdx < 0) return steps;
  const last = steps[lastIdx];
  const tail = steps.slice(lastIdx + 1);
  const endS = Math.max(ctx.timeS, lastS, ...steps.map((st) => st.pourEndS ?? 0));
  const kind: StepKind = LIFT_METHODS.includes(ctx.method) ? "remove" : "serve";
  const line = tx(ctx, finishLine(ctx, last));
  const title = tx(ctx, "step.finish.title");
  const folded = tail.map((st) => `${st.title}: ${st.detail}`);
  const merge = last.kind === "remove" || last.kind === "serve" || last.kind === "press" || (!last.kind && lastS >= endS);
  if (merge) {
    const note = [last.note, last.detail, ...folded].filter(Boolean).join(" ");
    return [...steps.slice(0, lastIdx), { ...last, kind: last.kind ?? kind, title, detail: line, ...(note ? { note } : {}) }];
  }
  const note = folded.join(" ");
  return [...steps.slice(0, lastIdx + 1), { at: endClock(endS), title, detail: line, kind, ...(note ? { note } : {}) }];
}

function buildRawSteps(ctx: BrewStepCtx): BrewStep[] {
  const bloom = Math.round(ctx.coffeeG * (ctx.gassy ? 3 : 2));
  const pour60 = Math.round(ctx.waterG * 0.6);
  const t = formatBrewTime(ctx.timeS);
  const temp = `${ctx.kettleC.toFixed(0)} °C`;
  const stall = stallOf(ctx);

  switch (ctx.method) {
    case "v60":
      return v60Steps(ctx, bloom, pour60, temp, t, stall);
    case "kalita":
      return kalitaSteps(ctx, bloom, temp, t, stall);
    case "origami":
      return origamiSteps(ctx, temp, t, stall);
    case "siphon":
      return siphonSteps(ctx, temp, t);
    case "phin":
      return phinSteps(ctx, temp, t);
    case "batch":
      return batchSteps(ctx, temp, t);
    case "chemex":
      if (ctx.technique === "stumptown") {
        return [
          prep(ctx, "step.chemex.stumptown.prep"),
          bloomStep({ at: "0:00", title: tx(ctx, "step.chemex.stumptown.bloom.title"), detail: tx(ctx, "step.chemex.stumptown.bloom.detail", { bloom: Math.round(ctx.waterG * (150 / 700)), temp }) }, 0, Math.round(ctx.waterG * (150 / 700))),
          pourStep({ at: "0:45", title: tx(ctx, "step.chemex.stumptown.mid.title"), detail: tx(ctx, "step.chemex.stumptown.mid.detail", { mid: Math.round(ctx.waterG * (450 / 700)) }) }, Math.round(ctx.waterG * (150 / 700)), Math.round(ctx.waterG * (450 / 700))),
          pourStep({ at: "1:45", title: tx(ctx, "step.chemex.stumptown.top.title"), detail: tx(ctx, "step.chemex.stumptown.top.detail", { w: ctx.waterG, t }) }, Math.round(ctx.waterG * (450 / 700)), ctx.waterG),
        ];
      }
      if (ctx.technique === "standard") {
        // CHEMEX's guide: a small circular bloom, ~30 s, then slow circular pours of the rest. Bloom size is a Kaffe heuristic (~2x dose).
        return standardPourSteps(ctx, prep(ctx, "step.chemex.prep"), temp, t, stall, { waitS: 30 });
      }
      return [
        prep(ctx, "step.chemex.prep"),
        bloomStep({ at: "0:00", title: tx(ctx, "step.chemex.bloom.title"), detail: tx(ctx, "step.chemex.bloom.detail", { bloom: Math.max(60, bloom) }) }, 0, Math.max(60, bloom)),
        pourStep({ at: "0:45", title: tx(ctx, "step.chemex.mid.title"), detail: tx(ctx, "step.chemex.mid.detail", { pour60 }) }, Math.max(60, bloom), pour60),
        pourStep({ at: "1:15", title: tx(ctx, "step.chemex.total.title"), detail: tx(ctx, "step.chemex.total.detail", { w: ctx.waterG }) }, pour60, ctx.waterG),
        act({ at: "1:45", title: tx(ctx, "step.chemex.stir.title"), detail: tx(ctx, "step.chemex.stir.detail", { t }) }, "stir", "stir-round"),
      ];
    case "switch":
      return switchSteps(ctx, bloom, temp, t, stall);
    case "clever":
      return cleverSteps(ctx, temp, t);
    case "aeropress":
      return aeroSteps(ctx, temp, t);
    case "frenchpress":
      return frenchSteps(ctx, temp, t);
    case "orea":
      return oreaSteps(ctx, temp, t, stall);
    case "coldbrew":
      return coldSteps(ctx);
    case "moka":
      if (ctx.technique === "standard") {
        return [
          prep(ctx, "step.moka.standard.prep", { temp, coffee: ctx.coffeeG }),
          { at: "0:00", title: tx(ctx, "step.moka.standard.heat.title"), detail: tx(ctx, "step.moka.standard.heat.detail") },
          act({ at: `~${t}`, title: tx(ctx, "step.moka.standard.done.title"), detail: tx(ctx, "step.moka.standard.done.detail") }, "remove"),
        ];
      }
      return [
        prep(ctx, "step.moka.prep", { temp, coffee: ctx.coffeeG }),
        { at: "0:00", title: tx(ctx, "step.moka.heat.title"), detail: tx(ctx, "step.moka.heat.detail") },
        act({ at: `~${t}`, title: tx(ctx, "step.moka.blonde.title"), detail: tx(ctx, "step.moka.blonde.detail") }, "remove"),
        act({ at: at(ctx, "step.at.stop"), title: tx(ctx, "step.moka.stop.title"), detail: tx(ctx, "step.moka.stop.detail") }, "remove"),
      ];
    case "espresso":
      return espressoSteps(ctx, temp);
    case "cupping":
      return [
        prep(ctx, "step.cupping.prep", { coffee: ctx.coffeeG }),
        pourStep({ at: "0:00", title: tx(ctx, "step.cupping.pour.title"), detail: tx(ctx, "step.cupping.pour.detail", { w: ctx.waterG, temp }) }, 0, ctx.waterG),
        act({ at: "4:00", title: tx(ctx, "step.cupping.break.title"), detail: tx(ctx, "step.cupping.break.detail") }, "stir", "break"),
        { at: "8:00–10:00", title: tx(ctx, "step.cupping.slurp.title"), detail: tx(ctx, "step.cupping.slurp.detail") },
      ];
  }
}

/**
 * Put the grinder's starting setting next to the grind word in the Prep card:
 * "grind medium-coarse" → "grind medium-coarse (18 clicks)".
 */
export function withGrindSetting(
  steps: BrewStep[],
  locale: Locale,
  grind: Grind,
  setting: { value: string; clicks: boolean } | undefined,
): BrewStep[] {
  if (!setting) return steps;
  const prepAt = recipeText(locale, "step.at.prep");
  const word = recipeText(locale, `step.grind.${grind}` as RecipeKey);
  const note = recipeText(locale, setting.clicks ? "step.grind.clicks" : "step.grind.setting", { n: setting.value });
  const prepIdx = steps.findIndex((step) => step.at === prepAt);
  if (prepIdx < 0) return steps;
  return steps.map((step, i) => {
    if (i !== prepIdx) return step;
    // A Prep text that never names the grind (e.g. a hand-written Mine recipe) still gets the setting.
    const detail = step.detail.includes(word)
      ? step.detail.replace(word, `${word} (${note})`)
      : `${step.detail}${recipeText(locale, "step.grind.grinder", { note })}`;
    return { ...step, detail };
  });
}
