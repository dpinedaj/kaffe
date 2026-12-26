import { useState } from "react";
import { useI18n } from "./i18n/LocaleContext";
import type { MessageKey } from "./i18n/en";
import CoachHost, { type CoachRequest } from "./shared/components/CoachHost";
import type { AttachItem } from "./shared/components/AttachMenu";
import type { AppMode } from "./shared/lib/appMode";
import type { CoachAttachment } from "./shared/lib/ai/chatStore";
import { hasCurve, type SavedProfile } from "./shared/lib/storage";
import type { RoastIntent } from "./shared/lib/roastIntent";
import { BrewCoachExtras } from "./brew/components/CoachCards";
import { brewAttachment } from "./brew/lib/ai/attachments";
import { readBrewScreen } from "./brew/lib/ai/brewContext";
import type { BrewCheck } from "./brew/lib/ai/checkProposal";
import { BREW_AREA } from "./brew/lib/ai/skills";
import type { UserBrewRecipe } from "./brew/lib/brewRecipes";
import { RoastCoachExtras } from "./roast/components/CoachCards";
import { UPLOAD_EXTS, fileAttachment, libraryAttachment, overlayAttachment, studioAttachment } from "./roast/lib/ai/attachments";
import { ROAST_AREA } from "./roast/lib/ai/skills";
import type { OverlayTrack } from "./roast/lib/overlay";

export type RoastScreen = "studio" | "overlay" | "library" | "live";

/**
 * The coach, loaded on first tap. This shell file is the one place that knows both areas: it hands the shared
 * coach UI each area's config, attach menu, proposal cards and example prompts.
 */
export default function CoachRoot({
  mode,
  screen,
  request,
  studioIntent,
  overlayTracks,
  library,
  liveAttachment,
  onClose,
  onOpenRecipe,
  onApplyCheck,
  onOpenInGenerate,
}: {
  mode: AppMode;
  screen: RoastScreen;
  request: CoachRequest | null;
  studioIntent: RoastIntent;
  overlayTracks: OverlayTrack[];
  library: SavedProfile[];
  liveAttachment: CoachAttachment | null;
  onClose: () => void;
  onOpenRecipe: (recipe: UserBrewRecipe) => void;
  onApplyCheck: (check: BrewCheck) => void;
  onOpenInGenerate: (intent: RoastIntent) => void;
}) {
  const { t } = useI18n();
  const brewLabel = () => {
    const snap = readBrewScreen();
    return snap ? t("coach.label.brew", { name: snap.coffee?.name ?? snap.recipe.technique ?? snap.recipe.method }) : "";
  };
  const brewSnapshot = (): CoachAttachment | null => {
    const snap = readBrewScreen();
    return snap ? brewAttachment({ ...snap, label: brewLabel() }) : null;
  };
  const studio = () => studioAttachment(studioIntent, t("coach.label.studio", { name: studioIntent.name || "-" }));
  const overlay = () => overlayAttachment(overlayTracks, t("coach.label.overlay", { n: overlayTracks.length }));

  // Frozen when the coach opens: the screen the button was tapped on.
  const [start] = useState(() => {
    if (mode === "brew") return [brewSnapshot()].filter((a): a is CoachAttachment => a !== null);
    if (screen === "studio") return [studio()];
    if (screen === "overlay" && overlayTracks.length > 0) return [overlay()];
    return [];
  });

  const attachItems: AttachItem[] = [
    { key: "brew", label: t("coach.attach.brew"), disabled: readBrewScreen() === null, build: () => brewSnapshot()! },
    { key: "studio", label: t("coach.attach.studio"), build: studio },
    { key: "overlay", label: t("coach.attach.overlay"), disabled: overlayTracks.length === 0, build: overlay },
    {
      key: "library",
      label: t("coach.attach.library"),
      disabled: !library.some(hasCurve),
      options: library.filter(hasCurve).map((p) => ({
        value: p.id,
        label: p.curveName || p.name,
        build: () => libraryAttachment(p, t("coach.label.library", { name: p.curveName || p.name })),
      })),
    },
    { key: "live", label: t("coach.attach.live"), disabled: !liveAttachment, build: () => liveAttachment! },
    { key: "upload", label: t("coach.upload"), upload: { exts: [...UPLOAD_EXTS], read: fileAttachment } },
  ];

  const examples: MessageKey[] =
    mode === "brew"
      ? ["coach.ex.brew.recipe", "coach.ex.brew.sour", "coach.ex.brew.grind"]
      : screen === "overlay"
        ? ["coach.ex.overlay.compare", "coach.ex.overlay.next", "coach.ex.studio.light"]
        : screen === "studio"
          ? ["coach.ex.studio.light", "coach.ex.studio.sweet", "coach.ex.general.research"]
          : ["coach.ex.general.roast", "coach.ex.studio.light", "coach.ex.general.research"];

  return (
    <CoachHost
      area={mode}
      configs={{ brew: BREW_AREA, roast: ROAST_AREA }}
      startAttachments={start}
      request={request}
      attachItems={attachItems}
      examples={examples}
      onClose={onClose}
      renderExtras={(m, skill, area) => {
        // A brew skill's reply shows brew cards only and a roast skill's roast cards only. Research (both areas) shows
        // whichever block came back; kaffe-check cards always belong to the chat's own area.
        const side = skill?.area ?? area;
        const brew = side !== "roast";
        const roast = side !== "brew";
        return (
          <>
            {brew && (
              <BrewCoachExtras text={m.content} skill={skill} withChecks={side === "brew" || (side === "both" && area === "brew")} canApply={readBrewScreen() !== null} onOpenRecipe={onOpenRecipe} onApplyCheck={onApplyCheck} />
            )}
            {roast && (
              <RoastCoachExtras text={m.content} skill={skill} withChecks={side === "roast" || (side === "both" && area === "roast")} studioIntent={studioIntent} onOpenInGenerate={onOpenInGenerate} />
            )}
          </>
        );
      }}
    />
  );
}
