import { useState } from "react";
import { Button } from "../../shared/components/ui";
import { Short } from "../../shared/components/Short";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import {
  COLOR_MAX,
  COLOR_MIN,
  COLOR_SCALES,
  makeReading,
  sanitizeMeasured,
  type ColorScale,
} from "../../shared/lib/roastColor";
import { roastDateFor, type SavedProfile } from "../../shared/lib/storage";

const INPUT = "rounded-md bg-card2 px-2 py-1 text-[12px] text-fg outline-none placeholder:text-muted";

/** Roast colour readings for one roast: Agtron ground or whole bean, several allowed. */
export function ColorLog({
  item,
  onPatch,
}: {
  item: SavedProfile;
  onPatch: (partial: Pick<SavedProfile, "colors" | "measured">) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState<ColorScale>("agtron-ground");
  const [value, setValue] = useState("");
  const [on, setOn] = useState(roastDateFor(0));
  const [note, setNote] = useState("");
  // As with the notes: a box not typed in follows the stored value.
  const [fcTyped, setFc] = useState<string | null>(null);
  const [dropTyped, setDrop] = useState<string | null>(null);
  const fc = fcTyped ?? item.measured?.fcTempC?.toString() ?? "";
  const drop = dropTyped ?? item.measured?.dropTempC?.toString() ?? "";
  const readings = item.colors ?? [];
  const num = Number(value);
  const valid = value !== "" && Number.isFinite(num) && num >= COLOR_MIN && num <= COLOR_MAX;

  function add() {
    const r = valid ? makeReading(scale, num, on, note) : null;
    if (!r) return;
    const measured = sanitizeMeasured({
      ...item.measured,
      fcTempC: fc === "" ? undefined : Number(fc),
      dropTempC: drop === "" ? undefined : Number(drop),
    });
    onPatch({ colors: [...readings, r], measured });
    setFc(null);
    setDrop(null);
    setValue("");
    setNote("");
  }

  return (
    <div className="mt-2 text-[12px]">
      <div className="flex flex-wrap items-center gap-2 text-muted">
        <span>{t("color.title")}</span>
        {readings.map((r) => (
          <span key={r.id} className="flex items-center gap-1 rounded-md bg-card2 px-2 py-1 text-fg" title={r.note}>
            {r.value} · {t(`color.scale.${r.scale}` as MessageKey)} · {r.measuredOn}
            <button
              type="button"
              aria-label={t("common.delete")}
              className="text-muted"
              onClick={() => onPatch({ colors: readings.filter((x) => x.id !== r.id), measured: item.measured })}
            >
              ×
            </button>
          </span>
        ))}
        <button type="button" className="text-accent-ink" onClick={() => setOpen(!open)}>
          {open ? t("library.less") : t("color.add")}
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-card2/40 p-2">
          <div className="flex flex-wrap items-center gap-2">
            <select value={scale} onChange={(e) => setScale(e.target.value as ColorScale)} className={INPUT}>
              {COLOR_SCALES.map((s) => (
                <option key={s} value={s}>
                  {t(`color.scale.${s}` as MessageKey)}
                </option>
              ))}
            </select>
            <input
              type="number"
              inputMode="decimal"
              min={COLOR_MIN}
              max={COLOR_MAX}
              step="0.1"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t("color.valuePh")}
              aria-label={t("color.value")}
              className={`${INPUT} w-20`}
            />
            <input type="date" value={on} onChange={(e) => setOn(e.target.value)} aria-label={t("color.measuredOn")} className={INPUT} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={fc}
              onChange={(e) => setFc(e.target.value)}
              placeholder={t("color.fcTemp")}
              aria-label={t("color.fcTemp")}
              className={`${INPUT} w-28`}
            />
            <input
              type="number"
              inputMode="decimal"
              value={drop}
              onChange={(e) => setDrop(e.target.value)}
              placeholder={t("color.dropTemp")}
              aria-label={t("color.dropTemp")}
              className={`${INPUT} w-28`}
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("color.notePh")}
              aria-label={t("color.notePh")}
              className={`${INPUT} min-w-0 flex-1`}
            />
            <Button size="sm" disabled={!valid} onClick={add}>
              {t("common.add")}
            </Button>
          </div>
          <div className="text-muted">
            <Short text={t("color.help")} />
          </div>
        </div>
      )}
    </div>
  );
}
