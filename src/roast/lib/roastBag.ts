import type { RoastToBag } from "../../shared/lib/roastToBag";
import { hasCurve, type SavedProfile } from "../../shared/lib/storage";

/** When a saved roast was roasted: its roast day (local noon, so the calendar day survives any zone), else its newest Live record, else `now`. */
export function roastedAtOf(item: Pick<SavedProfile, "roastedOn" | "roasts">, now = new Date()): string {
  if (item.roastedOn && /^\d{4}-\d{2}-\d{2}$/.test(item.roastedOn)) return `${item.roastedOn}T12:00:00`;
  const times = (item.roasts ?? []).map((r) => r.at).filter((at) => !Number.isNaN(new Date(at).getTime()));
  if (times.length) return times.reduce((a, b) => (new Date(b).getTime() > new Date(a).getTime() ? b : a));
  return now.toISOString();
}

/** A Library roast as a bag for My coffees. The roast id is the Library id, which Brew's Profile tab links by. */
export function bagFromSaved(item: SavedProfile, now = new Date()): RoastToBag {
  const bag = { roastId: item.id, name: item.curveName || item.name, roastedAt: roastedAtOf(item, now) };
  // With no curve there was no plan either, so no bean to claim.
  if (!hasCurve(item)) return bag;
  const i = item.intent;
  return {
    ...bag,
    originId: i.originId || undefined,
    varietyId: i.varietyId || undefined,
    process: i.process,
    altitudeM: i.altitudeM > 0 ? i.altitudeM : undefined,
    roastStyle: i.roastStyle,
  };
}

/** A roast just finished in Roast mode: the session's profile (when it came from the Library) and the session start. */
export function bagFromSession(
  session: { id: string; startedAt: string },
  profileName: string | undefined,
  saved: SavedProfile | undefined,
): RoastToBag {
  if (saved) return { ...bagFromSaved(saved), roastedAt: session.startedAt };
  return { roastId: session.id, name: profileName || session.startedAt.slice(0, 10), roastedAt: session.startedAt };
}
