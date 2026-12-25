import { INSTANT_KINDS, type BrewStep } from "./brewCatalogue";
import type { TraceSample } from "./scale/drawdown";

export interface TimedStep {
  s: number;
  step: BrewStep;
}

export interface BrewTimeline {
  /** Steps with no clock (“Prep”) — done before pressing start. */
  prep: BrewStep[];
  timed: TimedStep[];
  /** Steps after the clock (“Stop”, “Taste”, “Dilute”). */
  after: BrewStep[];
  totalS: number;
}

/** Seconds from a step label: "0:45", "~1:00", "8:00–10:00" (start), "45 s", "16 h". Anything else is not on the clock. */
export function stepSeconds(at: string): number | null {
  const clean = at.trim().replace(/^~/, "");
  const clock = clean.match(/^(\d+):(\d{2})/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const secs = clean.match(/^(\d+)\s*s$/);
  if (secs) return Number(secs[1]);
  const hours = clean.match(/^(\d+(?:\.\d+)?)\s*h$/);
  if (hours) return Math.round(Number(hours[1]) * 3600);
  return null;
}

export function buildTimeline(steps: BrewStep[], totalS: number): BrewTimeline {
  const prep: BrewStep[] = [];
  const timed: TimedStep[] = [];
  const after: BrewStep[] = [];
  for (const step of steps) {
    const s = stepSeconds(step.at);
    if (s == null) (timed.length ? after : prep).push(step);
    else timed.push({ s, step });
  }
  timed.sort((a, b) => a.s - b.s);
  const lastAt = timed.length ? timed[timed.length - 1].s : 0;
  // A last card that is a pour (a bypass / dilute step) is not over until the pour window is.
  const lastPourEnd = timed.reduce((m, item) => Math.max(m, item.step.pourEndS ?? 0), 0);
  return { prep, timed, after, totalS: Math.max(totalS, lastAt, lastPourEnd) };
}

/** Index of the step running at `t` seconds (−1 before the first timed step). */
export function stepIndexAt(timeline: BrewTimeline, t: number): number {
  let idx = -1;
  for (let i = 0; i < timeline.timed.length; i++) {
    if (timeline.timed[i].s <= t) idx = i;
  }
  return idx;
}

export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

export interface StepPhase {
  /** "pour": water going in; "wait": pour done, drain / steep; "instant": a single action; "other": plain timed card. */
  phase: "pour" | "wait" | "instant" | "other";
  /** Seconds until this phase ends (pour: until the pour should be done; otherwise until the next step). */
  remainingS: number;
  /** Scale reading the pour should have reached right now (pour and wait phases). */
  expectedG?: number;
  /** Clock second the pour should be finished by (pour and wait phases). */
  pourEndS?: number;
}

/**
 * What a running step is asking of you right now. `nextStartS` is when the next step (or the end) begins.
 * The scale target ramps linearly from `fromG` to `toG` over the pour window.
 */
export function stepPhase(step: BrewStep, nextStartS: number, elapsedS: number): StepPhase {
  const untilNext = Math.max(0, nextStartS - elapsedS);
  if (step.kind && INSTANT_KINDS.includes(step.kind)) return { phase: "instant", remainingS: untilNext };
  const startS = stepSeconds(step.at);
  if ((step.kind === "pour" || step.kind === "bloom") && startS != null && step.toG != null && step.pourEndS != null) {
    const endS = Math.min(step.pourEndS, nextStartS);
    const toG = step.toG;
    const fromG = step.fromG ?? 0;
    if (elapsedS < endS) {
      const span = Math.max(1, endS - startS);
      const frac = Math.min(1, Math.max(0, (elapsedS - startS) / span));
      return { phase: "pour", remainingS: endS - elapsedS, expectedG: Math.round(fromG + (toG - fromG) * frac), pourEndS: endS };
    }
    return { phase: "wait", remainingS: untilNext, expectedG: toG, pourEndS: endS };
  }
  return { phase: "other", remainingS: untilNext };
}

/**
 * Brew-clock seconds of a "Drawdown done" tap. `zeroMs` is when the clock read 0:00. A paused clock stands at
 * `pausedAtS`; pass null while it runs, and after its end, where real time goes on counting.
 */
export function tapSeconds(nowMs: number, zeroMs: number, pausedAtS: number | null): number {
  return Math.round((pausedAtS ?? (nowMs - zeroMs) / 1000) * 10) / 10;
}

/** What is left of the scale readings and the drawdown tap after the clock is moved back to `toS`. */
export function rewind(trace: TraceSample[], tapS: number | null, toS: number): { trace: TraceSample[]; tapS: number | null } {
  return { trace: trace.filter((r) => r.tS <= toS), tapS: tapS != null && tapS > toS ? null : tapS };
}
