import { useI18n } from "../../i18n/LocaleContext";
import { Info } from "../../shared/components/Info";
import { Button } from "../../shared/components/ui";

/**
 * "Save to My coffees": a name field (the default name as placeholder) and a primary button. When the coffee is already
 * saved (`existing`), it says so and offers Open instead, so saving twice is not possible.
 */
export function SaveCoffee({
  name,
  onName,
  placeholder,
  onSave,
  existing,
  hint,
}: {
  name: string;
  onName: (v: string) => void;
  placeholder: string;
  onSave: () => void;
  existing?: { onOpen: () => void };
  /** One line behind an (i) next to the button. */
  hint?: string;
}) {
  const { t } = useI18n();
  if (existing) {
    return (
      <div className="mt-3 flex items-center justify-between gap-2" data-testid="save-coffee">
        <p className="text-[13px] text-green">{t("coffees.inMine")}</p>
        <Button size="sm" variant="secondary" onClick={existing.onOpen}>
          {t("coffees.open")}
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-2" data-testid="save-coffee">
      <input
        value={name}
        onChange={(e) => onName(e.target.value)}
        placeholder={placeholder}
        aria-label={t("coffees.name")}
        className="w-full rounded-xl bg-card2 px-3 py-2 text-[14px] text-white outline-none placeholder:text-muted"
      />
      <div className="flex items-center gap-2">
        <Button className="min-w-0 flex-1" onClick={onSave}>
          {t("coffees.saveTo")}
        </Button>
        {hint && <Info title={t("coffees.saveTo")}>{hint}</Info>}
      </div>
    </div>
  );
}
