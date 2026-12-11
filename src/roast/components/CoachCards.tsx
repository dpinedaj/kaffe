import type { MessageKey } from "../../i18n/en";
import { useI18n } from "../../i18n/LocaleContext";
import { ProposalCard, cardButton } from "../../shared/components/ProposalCard";
import type { CoachSkill } from "../../shared/lib/ai/skills/types";
import type { RoastIntent } from "../lib/generate";
import { ORIGINS, VARIETIES } from "../../shared/lib/knowledge";
import { parseRoastChecks } from "../lib/ai/checkProposal";
import { applyIntentPatch } from "../lib/ai/overlayCoach";
import { validateProfile } from "../lib/ai/profileCheck";
import { parseProfileBlocks } from "../lib/ai/profileProposal";

/** Cards under a roast coach reply: roast proposals (checked against the roast model) and one-change checks. */
export function RoastCoachExtras({
  text,
  skill,
  withChecks,
  studioIntent,
  onOpenInGenerate,
}: {
  text: string;
  skill: CoachSkill | null;
  /** Render kaffe-check cards: only the chat's own area does, so a check never shows twice. */
  withChecks?: boolean;
  studioIntent: RoastIntent;
  onOpenInGenerate: (intent: RoastIntent) => void;
}) {
  const { t } = useI18n();
  const profiles = parseProfileBlocks(text, { requireSources: skill?.requiresSources === true });
  const checks = withChecks === false ? [] : parseRoastChecks(text);
  return (
    <>
      {profiles.map((p, i) => {
        const v = validateProfile(p, studioIntent);
        return (
          <ProposalCard
            key={`p${i}`}
            title={t("coach.proposalTitle")}
            rows={labelledRows(p.intent, t)}
            status={v.status}
            reasons={v.reasons}
            sources={p.sources}
            note={t("coach.proposalNote")}
          >
            <button type="button" className={cardButton} onClick={() => onOpenInGenerate(applyIntentPatch(studioIntent, p.intent))}>
              {t("coach.openInGenerate")}
            </button>
          </ProposalCard>
        );
      })}
      {checks.map((c, i) => (
        <ProposalCard
          key={`c${i}`}
          title={c.diagnosis}
          rows={[
            [t("coach.check.change"), changeText(c.field, c.from, c.to, t)],
            ...(c.why ? ([[t("coach.check.why"), c.why]] as [string, string][]) : []),
          ]}
          note={c.intent ? undefined : t("coach.check.infoOnly")}
        >
          {c.intent && (
            <button type="button" className={cardButton} onClick={() => onOpenInGenerate(applyIntentPatch(studioIntent, c.intent))}>
              {t("coach.openInGenerate")}
            </button>
          )}
        </ProposalCard>
      ))}
    </>
  );
}

/** "field: value" rows with the labels the Generate screen uses (style, process, brew, flavours); other values stay as written. */
function labelledRows(intent: Partial<RoastIntent>, t: (key: MessageKey) => string): [string, string][] {
  const fieldLabel: Record<string, MessageKey> = {
    roastStyle: "studio.roastStyle",
    process: "studio.process",
    brew: "studio.brew",
    originId: "studio.origin",
    varietyId: "studio.variety",
    altitudeM: "studio.altitude",
    moisture: "studio.moisture",
    level: "studio.level",
  };
  return Object.entries(intent).map(([k, v]) => {
    const label = (key: string, raw: string) => {
      const out = t(key as MessageKey);
      return out === key ? raw : out;
    };
    let value = String(v);
    if (k === "roastStyle") value = label(`style.${v}`, value);
    else if (k === "process") value = label(`process.${v}`, value);
    else if (k === "brew") value = label(`brew.${v}`, value);
    else if (k === "originId") value = label(`origin.${v}`, ORIGINS.find((o) => o.id === v)?.name ?? value);
    else if (k === "varietyId") value = VARIETIES.find((x) => x.id === v)?.name ?? value;
    else if (k === "altitudeM" && typeof v === "number") value = `${v} m`;
    else if (k === "moisture" && typeof v === "number") value = `${v} %`;
    else if (k === "flavors" && Array.isArray(v)) value = (v as { id: string }[]).map((f) => label(`flavor.${f.id}`, f.id)).join(", ") || "-";
    return [fieldLabel[k] ? t(fieldLabel[k]) : k, value];
  });
}

/** "Nivel: 1.8 → 1.6" in the app's words: the same labels as the profile rows. */
function changeText(field: string, from: unknown, to: unknown, t: (key: MessageKey) => string): string {
  const row = (v: unknown) => labelledRows({ [field]: v } as Partial<RoastIntent>, t)[0];
  const [label, toText] = row(to);
  return `${label}: ${from !== undefined ? `${row(from)[1]} → ` : ""}${toText}`;
}
