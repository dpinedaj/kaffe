/** Fraction of the sheet height past which a drag-down dismisses. */
export const DISMISS_FRACTION = 0.25;
/** Release velocity (px/ms, downward) counted as a flick. */
export const FLICK_VELOCITY = 0.5;
/** Minimum travel (px) for a flick to count, so a tap-jitter never dismisses. */
export const FLICK_MIN_PX = 24;

/** Decide whether a released drag dismisses the sheet or snaps back. */
export function shouldDismiss(offsetPx: number, heightPx: number, velocityPxPerMs: number): boolean {
  if (offsetPx <= 0 || heightPx <= 0) return false;
  if (offsetPx >= heightPx * DISMISS_FRACTION) return true;
  return velocityPxPerMs >= FLICK_VELOCITY && offsetPx >= FLICK_MIN_PX;
}
