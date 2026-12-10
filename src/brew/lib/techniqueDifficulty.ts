/**
 * How demanding a technique is, read from its built steps. Kaffe heuristic (no published scale): every threshold
 * here is a rule of thumb for "how many things can go wrong at the bench", not a measurement.
 */
import type { BrewStep } from "./brewCatalogue";

export type Difficulty = "easy" | "medium" | "advanced";

export interface StepFacts {
  /** Bloom and pour cards, not counting a dilution pour after the brew. */
  pours: number;
  /** Separate swirl / stir cards (a swirl folded into a bloom card does not count). */
  agitation: number;
  /** Valve / cap actions: open, close, flip. */
  valve: number;
  /** A pour after the brew has ended (press, open, remove): dilution water. */
  bypass: boolean;
  /** The steps mention more than one kettle temperature. */
  tempChange: boolean;
}

const AGITATE_KINDS = new Set(["swirl", "stir"]);
const VALVE_KINDS = new Set(["open", "close", "flip"]);
const ENDED_KINDS = new Set(["press", "open", "remove", "flip"]);

/** Temperatures named in a text ("92 °C", "92-96 °C" counts the last number). */
function temps(text: string): number[] {
  return [...text.matchAll(/(\d{2,3})(?:[.,]\d)?\s*°\s*C/g)].map((m) => Number(m[1]));
}

export function stepFacts(steps: BrewStep[]): StepFacts {
  let pours = 0;
  let agitation = 0;
  let valve = 0;
  let bypass = false;
  let ended = false;
  for (const s of steps) {
    const kind = s.kind;
    if (kind === "pour" || kind === "bloom") {
      if (ended && kind === "pour") bypass = true;
      else pours += 1;
    }
    if (kind && AGITATE_KINDS.has(kind)) agitation += 1;
    if (kind && VALVE_KINDS.has(kind)) valve += 1;
    if (kind && ENDED_KINDS.has(kind)) ended = true;
  }
  // Setup (first card) and action cards only; free-text cards quote ranges ("92-96 °C"), not a change.
  const seen = new Set<number>();
  steps.forEach((s, i) => {
    if (i === 0 || s.kind) for (const c of temps(`${s.title} ${s.detail}`)) seen.add(c);
  });
  return { pours, agitation, valve, bypass, tempChange: seen.size > 1 };
}

/**
 * easy: up to 2 points, medium: up to 5, advanced: more.
 * Points: one per pour beyond two, one per swirl / stir card and per valve action, two for a bypass, two for a second temperature.
 */
export function techniqueDifficulty(steps: BrewStep[]): Difficulty {
  const f = stepFacts(steps);
  const points =
    Math.max(0, f.pours - 2) + f.agitation + f.valve + (f.bypass ? 2 : 0) + (f.tempChange ? 2 : 0);
  if (points <= 2) return "easy";
  if (points <= 5) return "medium";
  return "advanced";
}

export type SkipKind = "temperature" | "bypass" | "valve" | "agitation" | "pours";

/** What the everyday steps leave out compared with the tuned ones, in the order worth saying. */
export function everydaySkips(tuned: BrewStep[], everyday: BrewStep[]): SkipKind[] {
  const a = stepFacts(tuned);
  const b = stepFacts(everyday);
  const out: SkipKind[] = [];
  if (a.tempChange && !b.tempChange) out.push("temperature");
  if (a.bypass && !b.bypass) out.push("bypass");
  if (a.valve > b.valve) out.push("valve");
  if (a.agitation > b.agitation) out.push("agitation");
  if (a.pours > b.pours + 1) out.push("pours");
  return out;
}
