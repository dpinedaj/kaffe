import type { ReactNode, Ref } from "react";

export type StageTile = readonly [label: string, value: string];

/**
 * The persistent chart stage of the roast workspace: a stat strip (large value, small label) above a chart slot and an
 * optional footer. It never unmounts or changes size on a mode switch; only the content inside changes.
 * `fit` (desktop): sticky under the header and exactly the height of the viewport, the chart slot flexes.
 */
export function ChartStage({
  tiles,
  strip,
  note,
  fit = false,
  lead,
  footer,
  stageRef,
  children,
}: {
  tiles: readonly StageTile[];
  /** Replaces the tiles with custom content (Roast mode: the big clock), inside the same fixed-height strip. */
  strip?: ReactNode;
  /** One muted line under the strip (phones: the numbers that did not fit in the tiles). */
  note?: ReactNode;
  fit?: boolean;
  /** Rendered first (the mode switch). */
  lead?: ReactNode;
  footer?: ReactNode;
  stageRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div
      ref={stageRef}
      data-testid="chart-stage"
      style={{ viewTransitionName: "roast-stage" }}
      className={fit ? "sticky top-[9.125rem] flex h-[calc(100dvh-10.125rem)] min-w-0 flex-col gap-3 self-start" : "scroll-mt-32 space-y-2"}
    >
      {lead}
      {/* Fixed height in every mode: only the tile count and widths change. */}
      <div
        data-testid="studio-stats"
        className="grid h-[72px] gap-2"
        style={{ gridTemplateColumns: strip ? "minmax(0, 1fr)" : `repeat(${tiles.length || 3}, minmax(0, 1fr))` }}
      >
        {strip ??
          (tiles.length === 0
            ? // Nothing to sum up yet: quiet placeholders keep the stage the same height as in the other modes.
              [0, 1, 2].map((k) => <div key={k} aria-hidden="true" className="rounded-2xl bg-card/40" />)
            : null) ??
          tiles.map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col justify-center rounded-2xl bg-card px-3 py-2">
              <div className={`truncate leading-none font-semibold text-white ${fit ? "text-[24px]" : "text-[22px]"}`}>{value}</div>
              <div className="mt-1 truncate text-[11px] text-muted">{label}</div>
            </div>
          ))}
      </div>
      {!fit && <div className="h-4 px-1 text-[12px] leading-4 text-muted">{note}</div>}
      {children}
      {footer}
    </div>
  );
}
