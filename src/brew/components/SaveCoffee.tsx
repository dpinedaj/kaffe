import { useI18n } from "../../i18n/LocaleContext";
import { Info } from "../../shared/components/Info";
import { Button, Card, Row } from "../../shared/components/ui";

/**
 * "Save to My coffees", the same block for a bag and for a roast profile: a Name row (the suggested name as
 * placeholder, editable) and one primary button. Once the coffee is saved (`existing`) it says so and offers Open
 * instead, so the same coffee is never saved twice.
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
  /** Already in My coffees: `label` overrides the "In My coffees ✓" line (e.g. "Saved as …"). */
  existing?: { onOpen: () => void; label?: string };
  /** One line behind an (i) next to the button. */
  hint?: string;
}) {
  const { t } = useI18n();
  if (existing) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 px-1" data-testid="save-coffee">
        <p className="min-w-0 truncate text-[13px] text-green">{existing.label ?? t("coffees.inMine")}</p>
        <Button size="sm" variant="secondary" className="shrink-0" onClick={existing.onOpen}>
          {t("coffees.open")}
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-2 space-y-2" data-testid="save-coffee">
      <Card>
        <Row label={t("coffees.name")} last inline>
          <input
            value={name}
            onChange={(e) => onName(e.target.value)}
            placeholder={placeholder}
            aria-label={t("coffees.name")}
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === "Enter") onSave();
            }}
            className="w-full min-w-0 bg-transparent text-right text-[15px] text-white outline-none placeholder:text-label"
          />
        </Row>
      </Card>
      <div className="flex items-center gap-2">
        <Button className="min-w-0 flex-1" onClick={onSave}>
          {t("coffees.saveTo")}
        </Button>
        {hint && <Info title={t("coffees.saveTo")}>{hint}</Info>}
      </div>
    </div>
  );
}
