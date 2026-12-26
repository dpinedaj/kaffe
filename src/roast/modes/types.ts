import type { ReactNode } from "react";
import type { StageTile } from "../components/ChartStage";

/** What a mode contributes to the persistent roast workspace frame: content only, never layout. */
export interface ModeSlots {
  /** Left panel content (tabs and inputs on desktop, collapsible phases on phones). */
  panel: ReactNode;
  tiles: StageTile[];
  /** The tiles show in full, on two rows on narrow phones. */
  wholeTiles?: boolean;
  /** Custom strip content instead of tiles (Roast mode). */
  strip?: ReactNode;
  note?: ReactNode;
  /** The one-line summary in the desktop banner (Plan: the numbers; Live: the plan being followed). */
  summary?: string;
  /** The primary action in the desktop banner (Live: Start, Charge, Mark first crack, Done). */
  bannerAction?: ReactNode;
  /** The chart card shown inside the stage. */
  chart: ReactNode;
  /** Under the chart (actions, desktop). */
  footer?: ReactNode;
  /** Rendered outside the frame while the mode is active (the pinned mini chart). */
  extras?: ReactNode;
}
