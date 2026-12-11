import { KLOG_COL } from "./klog";
import { expandCurve, rorSeries } from "./curve";
import type { OverlayTrack } from "./overlay";
import type { Point } from "../../shared/lib/kpro";

export interface TrackSeries {
  id: string;
  /** Planned bean curve: the profile for a design, the log's own profile column for a log. */
  design: Point[];
  /** Measured bean temperature (logs only). */
  actual: Point[];
  rorDesign: Point[];
  rorActual: Point[];
  fanDesign: Point[];
  fanActual: Point[];
}

/** Per-track series for the stacked overlay panes: raw points, no smoothing, no curve math beyond what the logs carry. */
export function overlaySeries(tracks: OverlayTrack[], every = 2): { series: TrackSeries[]; tMax: number } {
  let tMax = 60;
  const series = tracks.map((track): TrackSeries => {
    const fanDesign = expandCurve(track.profile.fan);
    if (track.log) {
      const rows = track.log.rows.filter((r, i) => i % every === 0 && r[KLOG_COL.time] <= track.log!.roastEnd);
      const pick = (col: number, ok: (v: number) => boolean = () => true): Point[] =>
        rows.filter((r) => ok(r[col])).map((r) => ({ t: r[KLOG_COL.time], v: r[col] }));
      tMax = Math.max(tMax, rows[rows.length - 1]?.[KLOG_COL.time] ?? 0);
      return {
        id: track.id,
        design: pick(KLOG_COL.profile),
        actual: pick(KLOG_COL.meanTemp),
        rorDesign: pick(KLOG_COL.profileROR),
        rorActual: pick(KLOG_COL.actualROR),
        fanDesign,
        fanActual: pick(KLOG_COL.actualFanRPM, (v) => v > 1000),
      };
    }
    const poly = expandCurve(track.profile.roast);
    tMax = Math.max(tMax, poly[poly.length - 1]?.t ?? 0);
    return {
      id: track.id,
      design: poly,
      actual: [],
      rorDesign: rorSeries(poly).filter((p) => p.t > 20),
      rorActual: [],
      fanDesign,
      fanActual: [],
    };
  });
  return { series, tMax };
}
