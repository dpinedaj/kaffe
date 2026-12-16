import { useMemo } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { Card, DraftNumber, Row } from "../../shared/components/ui";
import { Short } from "../../shared/components/Short";
import { Sheet } from "../../shared/components/Sheet";
import { WATER_PRESETS, calcWater } from "../lib/waterRecipe";
import { withPick, type WaterChoice, type WaterPick } from "../lib/kitchenWater";

const g2 = (n: number) => n.toFixed(2);
const input =
  "w-24 bg-transparent text-right text-[15px] text-fg outline-none";

/** Water recipe sheet: distilled water plus Epsom salt, baking soda (and optional calcium chloride), or two bottles. */
export default function WaterTool({
  choice,
  onChange,
  onClose,
}: {
  /** The kitchen's water: the same choice the Kitchen row shows. */
  choice: WaterChoice;
  onChange: (next: WaterChoice) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { pick: preset, gh, kh, caShare, volumeL, source, hardG, bufG } = choice;
  const patch = (p: Partial<WaterChoice>) => onChange({ ...choice, ...p });
  // Editing the target by hand makes it a custom water.
  const custom = (p: Partial<WaterChoice>) => patch({ ...p, pick: "custom" });

  const r = useMemo(
    () =>
      calcWater({
        gh,
        kh,
        volumeL,
        caShare,
        source,
        bottles: { hardnessGPerKg: hardG, bufferGPerKg: bufG },
      }),
    [gh, kh, volumeL, caShare, source, hardG, bufG],
  );

  const tab = (on: boolean) =>
    `flex-1 rounded-md px-3 py-2 text-[13px] font-semibold ${on ? "bg-accent text-on-accent" : "text-muted"}`;
  const big = "text-[22px] font-semibold tabular-nums text-fg";

  return (
    <Sheet
      onClose={onClose}
      label={t("water.title")}
      z="z-[80]"
      scrimClassName="bg-ink/70"
      padBottom="pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      className="max-h-[92vh] max-w-lg space-y-3 overflow-y-auto bg-ink p-4"
    >
      {(close) => (
        <>
        <div data-sheet-drag className="flex items-center justify-between">
          <h3 className="text-[18px] font-semibold">{t("water.title")}</h3>
          <button
            type="button"
            className="rounded-lg bg-card px-3 py-1.5 text-[13px] font-medium text-accent-ink"
            onClick={close}
          >
            {t("water.close")}
          </button>
        </div>
        <div className="text-[13px] leading-relaxed text-muted">
          <Short text={t("water.intro")} />
        </div>
        <div className="rounded-xl bg-card px-3 py-2 text-[12px] leading-relaxed text-orange">
          <Short text={t("water.warn")} />
        </div>

        <Card>
          <Row label={t("water.preset")}>
            <select
              value={preset}
              onChange={(e) => {
                const next = e.target.value as WaterPick;
                onChange(withPick(choice, next));
                // The grams only apply to a recipe: a tap option goes back to the Kitchen.
                if (next === "unknown" || next === "soft" || next === "hard") close();
              }}
              className="w-full appearance-none bg-transparent text-left text-[15px] font-medium text-accent-ink outline-none sm:text-right"
            >
              {(["unknown", "soft", "hard"] as const).map((id) => (
                <option key={id} value={id}>
                  {t(`water.${id}` as MessageKey)}
                </option>
              ))}
              {WATER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(`water.preset.${p.id}` as MessageKey)} · {p.gh} / {p.kh}
                </option>
              ))}
              <option value="custom">{t("water.preset.custom")}</option>
            </select>
          </Row>
          <Row label={t("water.gh")} inline>
            <DraftNumber
              value={gh}
              onChange={(n) => custom({ gh: Math.max(0, n) })}
              className={input}
            />
          </Row>
          <Row label={t("water.kh")} inline>
            <DraftNumber
              value={kh}
              onChange={(n) => custom({ kh: Math.max(0, n) })}
              className={input}
            />
          </Row>
          <Row label={t("water.caShare")} inline>
            <span className="flex items-center gap-1">
              <DraftNumber
                value={Math.round(caShare * 100)}
                onChange={(n) => custom({ caShare: Math.min(100, Math.max(0, n)) / 100 })}
                className="w-16 bg-transparent text-right text-[15px] text-fg outline-none"
              />
              <span className="text-muted">%</span>
            </span>
          </Row>
          <Row label={t("water.volume")} last inline>
            <DraftNumber
              value={volumeL}
              onChange={(n) => patch({ volumeL: Math.max(0, n) })}
              className={input}
            />
          </Row>
        </Card>
        <div className="px-1 text-[11px] leading-relaxed text-muted">
          <Short text={t("water.caShareHelp")} />
        </div>

        <div
          className="flex rounded-lg bg-card2 p-0.5"
          role="tablist"
          aria-label={t("water.source")}
        >
          <button
            type="button"
            className={tab(source === "salts")}
            onClick={() => patch({ source: "salts" })}
          >
            {t("water.salts")}
          </button>
          <button
            type="button"
            className={tab(source === "bottles")}
            onClick={() => patch({ source: "bottles" })}
          >
            {t("water.bottles")}
          </button>
        </div>

        {source === "salts" ? (
          <Card>
            <Row label={t("water.epsom")} inline>
              <span className={big}>{g2(r.epsomG)} g</span>
            </Row>
            <Row
              label={t("water.bicarb")}
              inline
              last={r.cacl2G === 0 && caShare === 0}
            >
              <span className={big}>{g2(r.bicarbG)} g</span>
            </Row>
            {(caShare > 0 || r.cacl2G > 0) && (
              <Row label={t("water.cacl2")} inline last>
                <span className={big}>{g2(r.cacl2G)} g</span>
              </Row>
            )}
          </Card>
        ) : (
          <>
            <Card>
              <Row label={t("water.hardnessBottle")} inline>
                <span className={big}>{g2(r.hardnessBottleG)} g</span>
              </Row>
              <Row label={t("water.bufferBottle")} inline last>
                <span className={big}>{g2(r.bufferBottleG)} g</span>
              </Row>
            </Card>
            <Card>
              <Row label={`${t("water.hardnessBottle")} (g/kg)`} inline>
                <DraftNumber
                  value={hardG}
                  onChange={(n) => patch({ hardG: Math.max(1, n) })}
                  className={input}
                />
              </Row>
              <Row label={`${t("water.bufferBottle")} (g/kg)`} inline last>
                <DraftNumber
                  value={bufG}
                  onChange={(n) => patch({ bufG: Math.max(1, n) })}
                  className={input}
                />
              </Row>
            </Card>
            <div className="px-1 text-[11px] leading-relaxed text-muted">
              <Short text={`${t("water.bottleStrength")}. ${t("water.bottleHint")}`} />
            </div>
          </>
        )}

        <p className="px-1 text-[12px] leading-relaxed text-label">
          {t("water.ions", {
            mg: r.mgMgL.toFixed(1),
            ca: r.caMgL.toFixed(1),
            na: r.naMgL.toFixed(1),
            so4: r.sulfateMgL.toFixed(1),
            cl: r.chlorideMgL.toFixed(1),
          })}
        </p>
        <div className="px-1 text-[11px] leading-relaxed text-muted">
          <Short text={t("water.sources")} />
        </div>
        </>
      )}
    </Sheet>
  );
}
