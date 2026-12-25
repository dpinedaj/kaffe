/**
 * Where the event labels of a chart go. Each label stays on its line: centred on it, ending just left of it or starting
 * just right of it, in the first row where it fits.
 */
export type EventLabel = {
  /** The event line. */
  x: number;
  width: number;
};
export type PlacedLabel = {
  /** Left edge of the text. */
  left: number;
  row: number;
};
export type LabelSide = "center" | "left" | "right";

const NUDGE = 3;
const GAP = 4;

/**
 * Tries every combination (a chart has at most three events of a kind) and keeps the cheapest one: nothing overlapping or
 * outside `min`–`max`, then as few lines of other events under a label, low rows, and the sides listed first.
 */
export function placeLabels(
  labels: readonly EventLabel[],
  { min, max, rows, sides, taken = [] }: {
    min: number;
    max: number;
    rows: number;
    sides: readonly LabelSide[];
    /** Text already in the first row (the pane title). */
    taken?: readonly (readonly [number, number])[];
  },
): PlacedLabel[] {
  const options = labels.map(({ x, width }, i) =>
    Array.from({ length: rows }, (_, row) =>
      sides.map((side, rank) => {
        const at = side === "center" ? x - width / 2 : side === "left" ? x - NUDGE - width : x + NUDGE;
        const left = Math.max(min, Math.min(max - width, at));
        const crossed = labels.filter((o, j) => j !== i && o.x > left && o.x < left + width).length;
        const hidden = row === 0 && taken.some(([a, b]) => left < b + GAP && a < left + width + GAP);
        // Pushed off its own line by the chart's edge.
        const adrift = x < left - NUDGE || x > left + width + NUDGE;
        // A side label pushed back across its own line no longer reads as one side of it: worse than crossing another.
        const straddles = side !== "center" && x > left && x < left + width;
        return { left, row, cost: (hidden || adrift ? 1000 : 0) + (straddles ? 150 : 0) + crossed * 100 + row * 10 + rank };
      }),
    ).flat(),
  );
  let best: PlacedLabel[] = [];
  let bestCost = Infinity;
  const chosen: PlacedLabel[] = [];
  const search = (i: number, cost: number) => {
    if (cost >= bestCost) return;
    if (i === labels.length) {
      best = [...chosen];
      bestCost = cost;
      return;
    }
    for (const o of options[i]) {
      const clashes = chosen.filter(
        (p, j) => p.row === o.row && o.left < p.left + labels[j].width + GAP && p.left < o.left + labels[i].width + GAP,
      ).length;
      chosen.push({ left: o.left, row: o.row });
      search(i + 1, cost + o.cost + clashes * 1000);
      chosen.pop();
    }
  };
  search(0, 0);
  return best;
}
