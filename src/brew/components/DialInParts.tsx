import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel } from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { METHOD_NAME } from "../lib/brewCatalogue";
import { localClicks } from "./grindText";
import type { JournalEntry } from "../lib/journal";

/** "date · recipe · dose g : water g · grind" for one brew. */
export function useBrewHeadline() {
  const { t, locale } = useI18n();
  return (e: JournalEntry): string =>
    t("journal.row", {
      date: new Date(e.at).toLocaleDateString(locale === "es" ? "es" : "en"),
      method: e.recipe || METHOD_NAME[e.method] || e.method,
      dose: e.doseG,
      water: e.waterG,
      grind: e.settingLabel ? localClicks(e.settingLabel.split(" · ")[0], locale) : grindLabel(e.grind, t),
    });
}

/** Balance · strength · stars (flavours and note are shown separately). */
export function TasteSummary({ entry, withFlavors = true }: { entry: JournalEntry; withFlavors?: boolean }) {
  const { t } = useI18n();
  const x = entry.taste;
  if (!x) return <span className="text-muted">{t("journal.untasted")}</span>;
  return (
    <>
      {t(`taste.balance.${x.balance}` as MessageKey)} · {t(`taste.strength.${x.strength}` as MessageKey)}
      {x.stars ? ` · ${"★".repeat(x.stars)}` : ""}
      {withFlavors && x.flavors?.length ? ` · ${x.flavors.map((f) => t(`flavor.${f}` as MessageKey)).join(", ")}` : ""}
    </>
  );
}
