import { generateProfile, type RoastIntent } from "../generate";
import type { SavedProfile } from "../../../shared/lib/storage";
import type { OverlayTrack } from "../overlay";
import type { CoachAttachment } from "../../../shared/lib/ai/chatStore";
import { buildStudioContext, capContext } from "./coachContext";
import { buildOverlayReviewContext } from "./overlayCoach";
import { parseKpro } from "../../../shared/lib/kpro";
import { parseKlog } from "../klog";
import { PALETTE, trackFromLog, trackFromProfile } from "../overlay";

/** Snapshot size cap, characters of JSON. Kaffe heuristic: keeps a few attachments well inside provider limits. */
export const ATTACHMENT_MAX_CHARS = 12_000;

/** Capped JSON text of a context object, for storing as an attachment. */
export function snapshotContext(ctx: Record<string, unknown>, page: string): string {
  return JSON.stringify(capContext({ page, ...ctx }, ATTACHMENT_MAX_CHARS, ["allowed", "rules"]));
}

/** The Generate design in view. */
export function studioAttachment(intent: RoastIntent, label: string): CoachAttachment {
  return { kind: "studio", label, context: snapshotContext(buildStudioContext(intent, generateProfile(intent)), "studio") };
}

/** The tracks on the Overlay page. */
export function overlayAttachment(tracks: OverlayTrack[], label: string): CoachAttachment {
  return { kind: "overlay", label, context: snapshotContext(buildOverlayReviewContext(tracks), "overlay") };
}

/** A saved roast: its design numbers plus the notes and records kept with it. */
export function libraryAttachment(item: SavedProfile, label: string): CoachAttachment {
  const ctx = {
    ...buildStudioContext(item.intent, generateProfile(item.intent)),
    page: "library",
    roastedOn: item.roastedOn ?? null,
    notes: item.notes ? item.notes.slice(0, 600) : null,
    measured: item.measured ?? null,
    roasts: (item.roasts ?? []).slice(-3),
  };
  return { kind: "library", label, context: snapshotContext(ctx, "library") };
}

/** A Live snapshot already built by buildLiveContext. */
export function liveAttachment(ctx: Record<string, unknown>, label: string): CoachAttachment {
  return { kind: "live", label, context: snapshotContext(ctx, "live") };
}

/** File types the coach can read (parsed locally with the same parsers as the Overlay). */
export const UPLOAD_EXTS = [".kpro", ".klog"] as const;

/** A roast profile (.kpro) or log (.klog) as an attachment labelled with its file name. Throws when it cannot be parsed. */
export function fileAttachment(name: string, text: string): CoachAttachment {
  const lower = name.toLowerCase();
  const track = lower.endsWith(".kpro")
    ? trackFromProfile("upload", parseKpro(text, name), PALETTE[0])
    : lower.endsWith(".klog")
      ? trackFromLog("upload", parseKlog(text, name), PALETTE[0])
      : null;
  if (!track) throw new Error("unsupported file type");
  return overlayAttachment([track], name);
}
