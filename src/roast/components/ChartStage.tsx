import type { ReactNode, Ref } from "react";

export type StageTile = readonly [label: string, value: string];

/**
 * The persistent chart stage of the roast workspace: a stat strip (large value, small label) above a chart slot and an
 * optional footer. It never unmounts or changes size on a mode switch; only the content inside changes.
 * `fit` (desktop): sticky under the banner and exactly the height of the viewport, the chart slot flexes.
 */
export function ChartStage({
  tiles,
  strip,
  whole = false,
  note,
  fit = false,
  desk = false,
  deskFit = false,
  lead,
  footer,
  stageRef,
  children,
}: {
  tiles: readonly StageTile[];
  /** Replaces the tiles with custom content (Roast mode: the big clock), inside the same fixed-height strip. */
  strip?: ReactNode;
  /** The tiles show their label and value in full: they wrap, and take two rows on narrow phones (Review). */
  whole?: boolean;
  /** One muted line under the strip (phones: the numbers that did not fit in the tiles). */
  note?: ReactNode;
  fit?: boolean;
  /** The card desk (Plan, Live on lg+): no stat strip (the banner carries the numbers), the chart fills its column. */
  desk?: boolean;
  /** The desk fits the window: the stage is as tall as the cards beside it. */
  deskFit?: boolean;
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
      className={desk ? `flex min-w-0 flex-col gap-3 ${deskFit ? "min-h-0" : "min-h-[480px]"}` : fit ? "sticky top-[calc(var(--roast-banner-h,112px)+36px)] flex h-[calc(100dvh-var(--roast-banner-h,112px)-56px)] min-w-0 flex-col gap-3 self-start" : "scroll-mt-32 space-y-3"}
    >
      {lead}
      {/* Below lg the chart is the hero: it comes first, the numbers under it. */}
      {!fit && children}
      {/* Fixed height in every mode: only the tile count and widths change. */}
      {!desk && (
      <div
        data-testid="studio-stats"
        className={`grid ${fit ? `${whole ? "min-h-[96px]" : "h-[96px]"} gap-3` : `${whole ? "min-h-[72px]" : "h-[72px]"} gap-2.5`} ${whole ? "grid-cols-2 sm:grid-cols-4" : ""}`}
        style={whole ? undefined : { gridTemplateColumns: strip ? "minmax(0, 1fr)" : `repeat(${tiles.length || 3}, minmax(0, 1fr))` }}
      >
        {strip ??
          (tiles.length === 0
            ? // Nothing to sum up yet: quiet placeholders keep the stage the same height as in the other modes.
              [0, 1, 2].map((k) => <div key={k} aria-hidden="true" className="rounded-3xl bg-card/40" />)
            : null) ??
          tiles.map(([label, value]) => (
            <div key={label} className={`flex min-w-0 flex-col justify-center ${fit ? "bg-card rounded-3xl px-5 py-3" : "obsidian rounded-3xl px-3.5 py-2"}`}>
              <div className={`${whole ? "" : "truncate"} text-muted ${fit ? "text-[12px]" : "text-[11px] font-semibold"}`}>{label}</div>
              {whole ? (
                // "planned → actual (difference)" is long: smaller, and it breaks between values, never before a unit.
                <div className={`mt-1 leading-tight font-bold text-fg ${value.includes("→") ? "text-[17px]" : fit ? "text-[clamp(20px,1.75vw,30px)]" : "text-[22px]"}`}>
                  {value.replace(/ (?=°C|s\)|pt\))/g, "\u00a0")}
                </div>
              ) : (
                <div className={`truncate leading-none font-bold text-fg ${fit ? "mt-1.5 text-[clamp(20px,1.75vw,30px)] whitespace-nowrap" : "mt-1 text-[22px]"}`}>{value}</div>
              )}
            </div>
          ))}
      </div>
      )}
      {!fit && <div className="h-4 px-1 text-[12px] leading-4 text-muted">{note}</div>}
      {fit && children}
      {footer}
    </div>
  );
}
