import type { MessageKey } from "../../i18n/en";
import { useI18n } from "../../i18n/LocaleContext";
import { ProposalCard, cardButton } from "../../shared/components/ProposalCard";
import type { CoachSkill } from "../../shared/lib/ai/skills/types";
import { GRINDS, METHOD_NAME, formatBrewTime } from "../lib/brewCatalogue";
import type { UserBrewRecipe } from "../lib/brewRecipes";
import { parseBrewChecks, type BrewCheck } from "../lib/ai/checkProposal";
import { cupRatio, parseRecipeBlocks, recipeToUser, validateRecipe } from "../lib/ai/recipeProposal";

/** Cards under a brew coach reply: recipes (checked against the method's usual window) and one-change checks. */
export function BrewCoachExtras({
  text,
  skill,
  withChecks,
  canApply,
  onOpenRecipe,
  onApplyCheck,
}: {
  text: string;
  skill: CoachSkill | null;
  /** Render kaffe-check cards: only the chat's own area does, so a check never shows twice. */
  withChecks?: boolean;
  /** The Brew screen has a recipe a check could change. */
  canApply: boolean;
  onOpenRecipe: (recipe: UserBrewRecipe) => void;
  onApplyCheck: (check: BrewCheck) => void;
}) {
  const { t, locale } = useI18n();
  // A check's field and values in the app's words ("Molienda: media → media-fina"), not the block's ids.
  const FIELD: Record<string, MessageKey> = {
    grind: "coach.recipe.grind",
    doseG: "coach.recipe.dose",
    ratio: "coach.recipe.ratio",
    tempC: "coach.recipe.temp",
    timeS: "coach.recipe.time",
  };
  const checkLabel = (field: string) => (FIELD[field] ? t(FIELD[field]) : field);
  const checkValue = (field: string, v: string | number): string => {
    if (field === "grind" && typeof v === "string" && (GRINDS as string[]).includes(v)) return t(`grind.${v}` as MessageKey);
    if (typeof v !== "number") return String(v);
    if (field === "doseG") return `${v} g`;
    if (field === "ratio") return `1:${v}`;
    if (field === "tempC") return `${v} °C`;
    if (field === "timeS") return formatBrewTime(v);
    return String(v);
  };
  const recipes = parseRecipeBlocks(text, { requireSources: skill?.requiresSources === true });
  const checks = withChecks === false ? [] : parseBrewChecks(text);
  return (
    <>
      {recipes.map((p, i) => {
        const v = validateRecipe(p);
        const rows: [string, string][] = [
          [t("coach.recipe.method"), METHOD_NAME[p.method]],
          [t("coach.recipe.dose"), `${p.doseG} g`],
          [
            t("coach.recipe.ratio"),
            p.bypassG ? t("coach.recipe.ratioBypass", { r: p.ratio, g: p.bypassG, cup: Math.round(cupRatio(p) * 10) / 10 }) : `1:${p.ratio}`,
          ],
          [t("coach.recipe.temp"), `${p.tempC} °C`],
          [t("coach.recipe.grind"), t(`grind.${p.grind}` as MessageKey)],
        ];
        if (p.timeS) rows.push([t("coach.recipe.time"), formatBrewTime(p.timeS)]);
        if (p.flavour) rows.push([t("coach.recipe.flavour"), p.flavours.length ? p.flavours.map((id) => t(`flavor.${id}` as MessageKey)).join(", ") : p.flavour]);
        const pours = p.steps.filter((x) => x.toG !== undefined);
        if (pours.length) rows.push([t("coach.recipe.pours"), pours.map((x) => `${formatBrewTime(x.atS)} → ${x.toG} g`).join(", ")]);
        if (p.water) rows.push([t("coach.recipe.water"), p.water]);
        if (p.credit) rows.push([t("coach.recipe.credit"), p.credit]);
        if (p.about) rows.push([t("coach.recipe.about"), p.about]);
        const described = p.steps.filter((x) => x.detail).length + (p.prep ? 1 : 0) + (p.tips.length ? 1 : 0);
        if (described) rows.push([t("coach.recipe.steps"), t("coach.recipe.stepsCount", { n: described })]);
        return (
          <ProposalCard
            key={`r${i}`}
            title={p.name || t("coach.recipe.title")}
            rows={rows}
            status={v.status}
            reasons={v.reasons}
            sources={p.sources}
            note={t("coach.recipe.note")}
          >
            <button type="button" className={cardButton} onClick={() => onOpenRecipe(recipeToUser(p, locale, t("coach.recipe.defaultName")))}>
              {t("coach.openInBrew")}
            </button>
          </ProposalCard>
        );
      })}
      {checks.map((c, i) => (
        <ProposalCard
          key={`c${i}`}
          title={c.diagnosis}
          rows={[
            [t("coach.check.change"), `${checkLabel(c.field)}: ${c.from !== undefined ? `${checkValue(c.field, c.from)} → ` : ""}${checkValue(c.field, c.to)}`],
            ...(c.why ? ([[t("coach.check.why"), c.why]] as [string, string][]) : []),
          ]}
          note={c.applicable ? undefined : t("coach.check.infoOnly")}
        >
          {c.applicable && canApply && (
            <button type="button" className={cardButton} onClick={() => onApplyCheck(c)}>
              {t("coach.applyNextBrew")}
            </button>
          )}
        </ProposalCard>
      ))}
    </>
  );
}
