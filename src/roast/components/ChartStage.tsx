import type { ReactNode } from "react";

export type StageTile = readonly [label: string, value: string];

/**
 * The chart "stage" shared by roast screens: a stat strip (large value, small label) above a chart slot and an optional
 * footer. `fit` (desktop): sticky under the header and exactly the height of the viewport, the chart slot flexes.
 * Otherwise it flows in the page (phones and tablets).
 */
export function ChartStage({
  tiles,
  note,
  fit = false,
  footer,
  children,
}: {
  tiles: readonly StageTile[];
  /** One muted line under the strip (phones: the numbers that did not fit in the tiles). */
  note?: ReactNode;
  fit?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-testid="chart-stage"
      className={fit ? "sticky top-[9.125rem] flex h-[calc(100dvh-10.125rem)] min-w-0 flex-col gap-3 self-start" : "space-y-2"}
    >
      <div
        data-testid="studio-stats"
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}
      >
        {tiles.map(([label, value]) => (
          <div key={label} className={`min-w-0 rounded-2xl bg-card px-3 ${fit ? "py-2" : "py-2"}`}>
            <div className={`truncate leading-none font-semibold text-white ${fit ? "text-[24px]" : "text-[22px]"}`}>{value}</div>
            <div className="mt-1 truncate text-[11px] text-muted">{label}</div>
          </div>
        ))}
      </div>
      {note != null && <div className="px-1 text-[12px] text-muted">{note}</div>}
      {children}
      {footer}
    </div>
  );
}
