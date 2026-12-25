import { describe, expect, it } from "vitest";
import { placeLabels, type EventLabel, type PlacedLabel } from "./chartLabels";

const planned = { min: 2, max: 298, rows: 2, sides: ["center", "left", "right"] as const };
const apart = (labels: EventLabel[], out: PlacedLabel[]) =>
  out.every((a, i) => out.every((b, j) => i === j || a.row !== b.row || a.left + labels[i].width <= b.left || b.left + labels[j].width <= a.left));

describe("placeLabels", () => {
  it("centres labels that have room", () => {
    expect(placeLabels([{ x: 100, width: 40 }, { x: 200, width: 40 }], planned)).toEqual([{ left: 80, row: 0 }, { left: 180, row: 0 }]);
  });

  it("parts two close lines to either side, in one row", () => {
    const labels = [{ x: 220, width: 60 }, { x: 244, width: 20 }];
    const out = placeLabels(labels, planned);
    expect(apart(labels, out)).toBe(true);
    expect(out.map((p) => p.row)).toEqual([0, 0]);
    expect(out[0].left + 60).toBeLessThanOrEqual(220);
  });

  it("keeps off the title and inside the chart", () => {
    const labels = [{ x: 110, width: 90 }, { x: 296, width: 40 }];
    const [first, last] = placeLabels(labels, { ...planned, taken: [[54, 105]] });
    expect(first).toEqual({ left: 113, row: 0 });
    expect(last.left + 40).toBeLessThanOrEqual(298);
  });

  it("steps down rather than lie across its own line", () => {
    const labels = [{ x: 150, width: 110 }, { x: 230, width: 94 }];
    const out = placeLabels(labels, { min: 50, max: 298, rows: 3, sides: ["right", "left"] });
    expect(apart(labels, out)).toBe(true);
    out.forEach((p, i) => expect(labels[i].x > p.left && labels[i].x < p.left + labels[i].width).toBe(false));
  });

  it("uses a second row when one is not enough", () => {
    const labels = [{ x: 50, width: 100 }, { x: 52, width: 100 }, { x: 54, width: 100 }];
    const out = placeLabels(labels, { min: 48, max: 298, rows: 3, sides: ["right", "left"] });
    expect(apart(labels, out)).toBe(true);
  });
});
