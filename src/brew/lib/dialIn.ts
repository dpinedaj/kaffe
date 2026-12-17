import type { Grind } from "./brewCatalogue";
import { bandForMethod, formatSetting, grinderById, OFFSET_MAX, resolveGrindSetting, snapSetting, stepGrindValue, type GrindSetting } from "./grinders";
import type { BrewMethod } from "./brewCatalogue";
import { GRIND_STEP_ORDER, snapped, type JournalEntry } from "./journal";
import { ratioFactor, stepGrind } from "./taste";

/** How the grind part of the suggestion was reached. */
export type DialBasis = "keep" | "step" | "bracket";

export interface NextDial {
  basis: DialBasis;
  /** The tasted brew the suggestion starts from. */
  from: JournalEntry;
  /** Grind move: dial labels (`kind: "setting"`) or grind words. */
  grind: {
    kind: "setting" | "word";
    direction: "finer" | "coarser" | "same";
    fromLabel: string;
    toLabel: string;
    clicks: boolean;
    /** Target dial value (kind "setting"). */
    toValue?: number;
    /** Grind word the target belongs to (the brew's own word when a dial value is used). */
    toGrind: Grind;
  };
  ratio: { from: number; to: number };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * What to brew next, from the latest tasted brew (rows newest first).
 * Sour goes finer, bitter coarser; with a sour and a bitter cup on the same grinder the suggestion is the
 * midpoint between the two settings (Kaffe heuristic: bracketing). Weak / strong move the ratio.
 */
export function nextDial(rowsNewestFirst: JournalEntry[]): NextDial | undefined {
  const idx = rowsNewestFirst.findIndex((e) => e.taste);
  if (idx < 0) return undefined;
  const e = rowsNewestFirst[idx];
  const taste = e.taste!;
  const older = rowsNewestFirst.slice(idx + 1);
  const dir: 1 | -1 | 0 = taste.balance === "sour" ? 1 : taste.balance === "bitter" ? -1 : 0;
  const ratio = { from: round1(e.ratio), to: round1(e.ratio * ratioFactor(taste.strength, e.method)) };

  const base = resolveGrindSetting(e.grinderId, e.method, e.grind);
  const grinder = e.setting != null ? grinderById(e.grinderId) : undefined;
  const setting = base && grinder && e.setting != null ? { ...base, at: snapped(e) } : undefined;
  const fmt = (v: number) => (grinder ? formatSetting(v, grinder.kind, grinder) : String(v));

  if (setting && grinder) {
    const fromV = snapped(e);
    const fromLabel = fmt(fromV);
    const clicks = grinder.kind === "clicks";
    if (dir === 0) {
      return {
        basis: "keep",
        from: e,
        grind: { kind: "setting", direction: "same", fromLabel, toLabel: fromLabel, clicks, toValue: fromV, toGrind: e.grind },
        ratio,
      };
    }
    const opposite = taste.balance === "sour" ? "bitter" : "sour";
    const other = older.find((o) => o.grinderId === e.grinderId && o.setting != null && o.taste?.balance === opposite);
    if (other) {
      const sourV = taste.balance === "sour" ? fromV : snapped(other);
      const bitterV = taste.balance === "bitter" ? fromV : snapped(other);
      // Sour must sit on the coarser side of bitter for the two to bracket the target.
      if (sourV > bitterV) {
        const mid = snapSetting((sourV + bitterV) / 2, grinder.kind);
        if (mid !== fromV && mid < sourV && mid > bitterV) {
          return {
            basis: "bracket",
            from: e,
            grind: {
              kind: "setting",
              direction: dir === 1 ? "finer" : "coarser",
              fromLabel,
              toLabel: fmt(mid),
              clicks,
              toValue: mid,
              toGrind: e.grind,
            },
            ratio,
          };
        }
      }
    }
    const step = stepGrindValue(setting, dir);
    if (step) {
      return {
        basis: "step",
        from: e,
        grind: {
          kind: "setting",
          direction: dir === 1 ? "finer" : "coarser",
          fromLabel: fmt(step.from),
          toLabel: fmt(step.to),
          clicks,
          toValue: step.to,
          toGrind: e.grind,
        },
        ratio,
      };
    }
  }

  const toGrind = dir === 0 ? e.grind : stepGrind(e.grind, dir);
  return {
    basis: dir === 0 ? "keep" : "step",
    from: e,
    grind: {
      kind: "word",
      direction: dir === 0 || toGrind === e.grind ? "same" : dir === 1 ? "finer" : "coarser",
      fromLabel: e.grind,
      toLabel: toGrind,
      clicks: false,
      toGrind,
    },
    ratio,
  };
}

/** Value of a grind on the chart's step axis (1 fine … 5 coarse). */
export function grindStepValue(g: Grind): number {
  return 5 - GRIND_STEP_ORDER.indexOf(g);
}

/** The grinder offset (-OFFSET_MAX..OFFSET_MAX) whose resulting setting lands closest to `target`. */
export function closestOffset(target: number, settingAt: (offset: number) => number | undefined): number {
  let best = 0;
  let bestD = Infinity;
  for (let o = -OFFSET_MAX; o <= OFFSET_MAX; o++) {
    const v = settingAt(o);
    if (v == null) continue;
    const d = Math.abs(v - target);
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && Math.abs(o) < Math.abs(best))) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/** An axis domain with round ends and a handful of tick values; flat data is padded by `flatPad`. */
export function niceDomain(
  values: number[],
  opts: { flatPad: number; minStep: number; target?: number },
): { domain: [number, number]; ticks: number[] } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 1e-9) {
    lo -= opts.flatPad;
    hi += opts.flatPad;
  } else {
    const pad = (hi - lo) * 0.1;
    lo -= pad;
    hi += pad;
  }
  const raw = Math.max(opts.minStep, (hi - lo) / (opts.target ?? 4));
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(opts.minStep, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-9) ?? raw);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const start = r(Math.floor(lo / step + 1e-9) * step);
  const end = r(Math.ceil(hi / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let v = start; v <= end + 1e-9; v = r(v + step)) ticks.push(v);
  return { domain: [start, end], ticks };
}

/** The dial range between the latest sour and the latest bitter cup on the same grinder (bitter side to sour side). */
export function sweetSpot(rowsNewestFirst: JournalEntry[]): { lo: number; hi: number } | undefined {
  const tasted = rowsNewestFirst.filter((e) => e.taste && e.setting != null && e.grinderId);
  const latest = tasted[0];
  if (!latest) return undefined;
  const same = tasted.filter((e) => e.grinderId === latest.grinderId);
  const sour = same.find((e) => e.taste?.balance === "sour");
  const bitter = same.find((e) => e.taste?.balance === "bitter");
  if (!sour || !bitter) return undefined;
  const lo = snapped(bitter);
  const hi = snapped(sour);
  return hi > lo ? { lo, hi } : undefined;
}

/** Where Kaffe's model put this brew's grind: the stored value, else the plain band position. */
function modelAtOf(e: JournalEntry): number | undefined {
  return e.modelAt ?? resolveGrindSetting(e.grinderId, e.method, e.grind)?.at;
}

export interface CoffeeCalibration {
  /** The tasted brew this comes from. */
  from: JournalEntry;
  /** Dial units to add to Kaffe's proposal on the same grinder and band (snapped). */
  grindBias?: number;
  /** Grind band the bias was learned in; it only carries within the same band. */
  band: string;
  /** Latest cup too weak / strong: scale the new recipe's own ratio. */
  strength?: "weak" | "strong";
}

/**
 * This coffee's calibration against Kaffe's model, from the latest tasted brew (Kaffe heuristic):
 * grindBias = the suggested next setting - the setting the model proposed for that brew.
 */
export function coffeeCalibration(rowsNewestFirst: JournalEntry[], grinderId: string | undefined): CoffeeCalibration | undefined {
  const next = nextDial(rowsNewestFirst);
  if (!next) return undefined;
  const e = next.from;
  const strength = e.taste?.strength === "right" ? undefined : e.taste?.strength;
  const out: CoffeeCalibration = { from: e, band: bandForMethod(e.method), strength };
  const model = modelAtOf(e);
  const kind = grinderById(e.grinderId)?.kind;
  if (grinderId && e.grinderId === grinderId && next.grind.kind === "setting" && next.grind.toValue != null && model != null && kind) {
    out.grindBias = snapSetting(next.grind.toValue - model, kind);
  }
  return out.grindBias == null && !strength ? undefined : out;
}

/** Card proposal plus the learned bias, snapped and kept inside the band and the burr-safe stop. */
export function biasedSetting(base: GrindSetting, bias: number): number {
  const floor = Math.max(base.lo, base.grinder.minSafe ?? base.lo);
  const v = snapSetting(base.at + bias, base.grinder.kind);
  return Math.min(base.hi, Math.max(floor, v));
}

/** Does a learned bias apply on `method`? Only within the grind band it was learned in. */
export function sameBand(cal: CoffeeCalibration, method: BrewMethod): boolean {
  return cal.band === bandForMethod(method);
}

/** The short form of a suggestion, for the Grind card and tile: which grind move, and the new ratio when it moves. */
export interface NextMove {
  grind: "keep" | "finer" | "coarser";
  /** Whole dial clicks, when the grinder counts in clicks and the move is at least one. */
  clicks?: number;
  /** Set when the ratio changes. */
  ratio?: number;
}

export function nextMove(next: NextDial): NextMove {
  const g = next.grind;
  const out: NextMove = { grind: g.direction === "same" ? "keep" : g.direction };
  const from = next.from.setting;
  if (out.grind !== "keep" && g.kind === "setting" && g.clicks && g.toValue != null && from != null) {
    const n = Math.round(Math.abs(g.toValue - from));
    if (n > 0) out.clicks = n;
  }
  if (next.ratio.to !== next.ratio.from) out.ratio = next.ratio.to;
  return out;
}
