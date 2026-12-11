import type { LiveEventKind } from "./coachContext";

/** No commentary closer than this to the previous one, ms. Kaffe heuristic: keeps cost and noise down. */
export const COMMENTARY_MIN_GAP_MS = 30_000;

export type FireResult = "sent" | "skipped" | "failed";

/**
 * Commentary at the four roast events only. Each event is sent at most once per roast (it counts as seen only when it
 * is actually sent, so a skipped one is not lost for good), none within `minGapMs` of the previous one except the roast
 * end, which always goes out (it is the summary and the last chance). Nothing runs when `enabled()` is false, a failing
 * `ask` never throws (the caller only sees "failed"), and a reply that arrives after `reset()` (a new roast) is dropped.
 */
export function createLiveCommentary(opts: {
  enabled: () => boolean;
  ask: (event: LiveEventKind) => Promise<string>;
  onComment: (event: LiveEventKind, text: string) => void;
  minGapMs?: number;
  now?: () => number;
}) {
  const gap = opts.minGapMs ?? COMMENTARY_MIN_GAP_MS;
  const now = opts.now ?? Date.now;
  const seen = new Set<LiveEventKind>();
  let lastAt: number | null = null;
  let generation = 0;
  return {
    reset() {
      generation++;
      seen.clear();
      lastAt = null;
    },
    async fire(event: LiveEventKind): Promise<FireResult> {
      if (seen.has(event) || !opts.enabled()) return "skipped";
      const t = now();
      if (event !== "roastEnd" && lastAt != null && t - lastAt < gap) return "skipped";
      seen.add(event);
      lastAt = t;
      const mine = generation;
      try {
        const text = (await opts.ask(event)).trim();
        if (mine !== generation) return "skipped";
        if (text) opts.onComment(event, text);
        return "sent";
      } catch {
        return "failed";
      }
    },
  };
}
