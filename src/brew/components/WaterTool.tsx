import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { Card, DraftNumber, Row } from "../../shared/components/ui";
import {
  DEFAULT_BOTTLES,
  WATER_PRESETS,
  calcWater,
  type MineralSource,
  type WaterPresetId,
} from "../lib/waterRecipe";

const g2 = (n: number) => n.toFixed(2);
const input =
  "w-24 bg-transparent text-right text-[15px] text-white outline-none";

/** Water recipe sheet: distilled water plus Epsom salt, baking soda (and optional calcium chloride), or two bottles. */
export default function WaterTool({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [preset, setPreset] = useState<WaterPresetId | "custom">("raoPerger");
  const [gh, setGh] = useState(90);
  const [kh, setKh] = useState(42);
  const [caShare, setCaShare] = useState(0);
  const [volumeL, setVolumeL] = useState(1);
  const [source, setSource] = useState<MineralSource>("salts");
  const [hardG, setHardG] = useState(DEFAULT_BOTTLES.hardnessGPerKg);
  const [bufG, setBufG] = useState(DEFAULT_BOTTLES.bufferGPerKg);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function pick(id: WaterPresetId | "custom") {
    setPreset(id);
    const p = WATER_PRESETS.find((x) => x.id === id);
    if (p) {
      setGh(p.gh);
      setKh(p.kh);
      setCaShare(p.caShare);
    }
  }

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
    `flex-1 rounded-md px-3 py-2 text-[13px] font-semibold ${on ? "bg-blue text-white" : "text-muted"}`;
  const big = "text-[22px] font-semibold tabular-nums text-white";

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t("water.title")}
    >
      <button
        type="button"
        aria-label={t("water.close")}
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
      />
      <div className="relative max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-ink p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h3 className="text-[18px] font-semibold">{t("water.title")}</h3>
          <button
            type="button"
            className="rounded-lg bg-card px-3 py-1.5 text-[13px] font-medium text-blue"
            onClick={onClose}
          >
            {t("water.close")}
          </button>
        </div>
        <p className="text-[13px] leading-relaxed text-muted">
          {t("water.intro")}
        </p>
        <p className="rounded-xl bg-card px-3 py-2 text-[12px] leading-relaxed text-orange">
          {t("water.warn")}
        </p>

        <Card>
          <Row label={t("water.preset")}>
            <select
              value={preset}
              onChange={(e) => pick(e.target.value as WaterPresetId | "custom")}
              className="w-full appearance-none bg-transparent text-left text-[15px] font-medium text-blue outline-none sm:text-right"
            >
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
              onChange={(n) => (setPreset("custom"), setGh(Math.max(0, n)))}
              className={input}
            />
          </Row>
          <Row label={t("water.kh")} inline>
            <DraftNumber
              value={kh}
              onChange={(n) => (setPreset("custom"), setKh(Math.max(0, n)))}
              className={input}
            />
          </Row>
          <Row label={t("water.caShare")} inline>
            <span className="flex items-center gap-1">
              <DraftNumber
                value={Math.round(caShare * 100)}
                onChange={(n) => (
                  setPreset("custom"),
                  setCaShare(Math.min(100, Math.max(0, n)) / 100)
                )}
                className="w-16 bg-transparent text-right text-[15px] text-white outline-none"
              />
              <span className="text-muted">%</span>
            </span>
          </Row>
          <Row label={t("water.volume")} last inline>
            <DraftNumber
              value={volumeL}
              onChange={(n) => setVolumeL(Math.max(0, n))}
              className={input}
            />
          </Row>
        </Card>
        <p className="px-1 text-[11px] leading-relaxed text-muted">
          {t("water.caShareHelp")}
        </p>

        <div
          className="flex rounded-lg bg-card2 p-0.5"
          role="tablist"
          aria-label={t("water.source")}
        >
          <button
            type="button"
            className={tab(source === "salts")}
            onClick={() => setSource("salts")}
          >
            {t("water.salts")}
          </button>
          <button
            type="button"
            className={tab(source === "bottles")}
            onClick={() => setSource("bottles")}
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
                  onChange={(n) => setHardG(Math.max(1, n))}
                  className={input}
                />
              </Row>
              <Row label={`${t("water.bufferBottle")} (g/kg)`} inline last>
                <DraftNumber
                  value={bufG}
                  onChange={(n) => setBufG(Math.max(1, n))}
                  className={input}
                />
              </Row>
            </Card>
            <p className="px-1 text-[11px] leading-relaxed text-muted">
              {t("water.bottleStrength")}. {t("water.bottleHint")}
            </p>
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
        <p className="px-1 text-[11px] leading-relaxed text-muted">
          {t("water.sources")}
        </p>
      </div>
    </div>,
    document.body,
  );
}
