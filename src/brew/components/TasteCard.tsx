import { useOtherTabs } from "../../shared/hooks/useOtherTabs";
import { forwardRef, useEffect, useMemo, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { grindTipLabel } from "../../i18n/labels";
import type { BrewMethod, Grind } from "../lib/brewCatalogue";
import type { GrindSetting } from "../lib/grinders";
import {
  BALANCES,
  STRENGTHS,
  tasteTips,
} from "../lib/taste";
import { loadTastes, saveTaste, tastesForLot, type TasteBalance, type TasteEntry, type TasteStrength } from "../../shared/lib/tasteLog";
import { Card } from "../../shared/components/ui";
import { Short } from "../../shared/components/Short";
import { FLAVORS, type FlavorId } from "../../shared/lib/knowledge";

const MAX_TASTED_FLAVORS = 3;

/** Multi-select flavour chips (max 3), shared by the taste card and the dial-in lists. */
function FlavorChips({ value, onToggle }: { value: FlavorId[]; onToggle: (id: FlavorId) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("taste.flavors")}>
      {FLAVORS.map((f) => {
        const on = value.includes(f.id);
        const full = !on && value.length >= MAX_TASTED_FLAVORS;
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={on}
            disabled={full}
            className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${on ? "bg-accent text-on-accent" : "bg-card2 text-label"} ${full ? "opacity-40" : ""}`}
            onClick={() => onToggle(f.id)}
          >
            {f.icon} {t(`flavor.${f.id}` as MessageKey)}
          </button>
        );
      })}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: T[];
  value: T | undefined;
  onChange: (v: T) => void;
  label: (v: T) => string;
}) {
  return (
    <div className="flex rounded-lg bg-card2 p-0.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className={`flex-1 rounded-md px-2 py-2 text-[13px] font-semibold sm:py-1.5 ${
            value === o ? "bg-accent text-on-accent" : "text-muted"
          }`}
          onClick={() => onChange(o)}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

export const TasteCard = forwardRef<
  HTMLElement,
  {
    lot: string;
    lotLabel?: string;
    method: BrewMethod;
    technique?: string;
    grind: Grind;
    /** Kitchen grinder setting for `grind`, so a grind tip can name the setting to go to. */
    setting?: GrindSetting;
    ratioN: number;
    /** Set while the Everyday recipe is on and the tuned one for this coffee differs. */
    tunedHint?: { name: string };
    onTryTuned?: () => void;
    /** Called after a cup is saved, with the saved entry. */
    onSaved?: (entry: TasteEntry) => void;
    /** Inside the After-brew sheet: no title and no Save button; the sheet saves through `onDraft`'s `commit`. */
    embedded?: boolean;
    onDraft?: (draft: { ready: boolean; commit: (as?: { lot: string; lotLabel?: string }) => void }) => void;
  }
>(function TasteCard({ lot, lotLabel, method, technique, grind, setting, ratioN, tunedHint, onTryTuned, onSaved, embedded, onDraft }, ref) {
  const { t, locale } = useI18n();
  const [balance, setBalance] = useState<TasteBalance | undefined>();
  const [strength, setStrength] = useState<TasteStrength | undefined>();
  const [stars, setStars] = useState<number | undefined>();
  const [note, setNote] = useState("");
  const [flavors, setFlavors] = useState<FlavorId[]>([]);
  const [items, setItems] = useState(() => loadTastes());
  useOtherTabs("kaffe.taste.v1", () => setItems(loadTastes()));
  const [saved, setSaved] = useState(false);
  const history = useMemo(() => tastesForLot(lot, items).slice(0, 3), [lot, items]);
  const ready = balance != null && strength != null;
  const tips = ready ? tasteTips(balance, strength, { grind, ratioN, method, setting }) : [];

  function save(as?: { lot: string; lotLabel?: string }) {
    if (!ready) return;
    const entry: TasteEntry = {
      at: new Date().toISOString(),
      lot: as?.lot ?? lot,
      lotLabel: as ? as.lotLabel : lotLabel,
      method,
      technique,
      balance,
      strength,
      stars,
      note: note.trim() || undefined,
      flavors: flavors.length ? flavors : undefined,
    };
    setItems(saveTaste(entry));
    setSaved(true);
    onSaved?.(entry);
  }

  // Tell the sheet whether there is something to save, and how to save it.
  useEffect(() => {
    onDraft?.({ ready: ready && !saved, commit: save });
  });

  function reset() {
    setBalance(undefined);
    setStrength(undefined);
    setStars(undefined);
    setNote("");
    setFlavors([]);
    setSaved(false);
  }

  return (
    <section ref={ref}>
      {!embedded && (
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("taste.title")}</h3>
      )}
      <Card className="space-y-3 p-4">
        <div className="grid gap-2 sm:grid-cols-[88px_1fr] sm:items-center">
          <span className="text-[13px] text-muted">{t("taste.balance")}</span>
          <Segmented
            options={BALANCES}
            value={balance}
            onChange={(v) => {
              setBalance(v);
              setSaved(false);
            }}
            label={(v) => t(`taste.balance.${v}` as MessageKey)}
          />
          <span className="text-[13px] text-muted">{t("taste.strength")}</span>
          <Segmented
            options={STRENGTHS}
            value={strength}
            onChange={(v) => {
              setStrength(v);
              setSaved(false);
            }}
            label={(v) => t(`taste.strength.${v}` as MessageKey)}
          />
        </div>

        {ready && (
          <div className="space-y-1">
            {tips.map((tip) => (
              <p key={tip.key} className="text-[13px] leading-relaxed text-fg">
                {t(tip.key, tip.vars?.grind ? { ...tip.vars, grind: grindTipLabel(tip.vars, t) } : tip.vars)}
              </p>
            ))}
          </div>
        )}

        {ready && tunedHint && onTryTuned && (balance !== "balanced" || strength === "weak") && (
          <div className="rounded-xl bg-card2 p-3">
            <p className="text-[13px] leading-relaxed text-label">{t("taste.tryTunedBody", { name: tunedHint.name })}</p>
            <button type="button" className="mt-2 text-[13px] font-semibold text-accent-ink" onClick={onTryTuned}>
              {t("taste.tryTuned")}
            </button>
          </div>
        )}

        {ready && (
          <div className="space-y-1.5">
            <div className="text-[13px] text-muted">{t("taste.flavors")}</div>
            <FlavorChips
              value={flavors}
              onToggle={(id) => {
                setFlavors(flavors.includes(id) ? flavors.filter((x) => x !== id) : [...flavors, id].slice(0, MAX_TASTED_FLAVORS));
                setSaved(false);
              }}
            />
          </div>
        )}

        {ready && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex gap-1" role="radiogroup" aria-label={t("taste.stars")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={stars === n}
                  className={`text-[22px] leading-none ${stars != null && n <= stars ? "text-orange" : "text-muted"}`}
                  onClick={() => setStars(stars === n ? undefined : n)}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("taste.notePh")}
              className="min-w-0 flex-1 rounded-xl bg-card2 px-3 py-2 text-[14px] text-fg outline-none placeholder:text-muted"
            />
            {embedded ? null : saved ? (
              <button type="button" className="rounded-xl px-3 py-2 text-[13px] font-semibold text-green" onClick={reset}>
                {t("taste.saved")}
              </button>
            ) : (
              <button type="button" className="rounded-xl bg-accent px-4 py-2 text-[13px] font-semibold text-on-accent" onClick={() => save()}>
                {t("taste.save")}
              </button>
            )}
          </div>
        )}

        {!ready && <div className="text-[12px] leading-relaxed text-muted"><Short text={t("taste.help")} /></div>}

        {history.length > 0 && (
          <div className="border-t border-line pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("taste.history")}</div>
            {history.map((h) => (
              <p key={h.at} className="mt-1 text-[12px] leading-relaxed text-label">
                {new Date(h.at).toLocaleDateString(locale === "es" ? "es" : "en")} ·{" "}
                {t(`taste.balance.${h.balance}` as MessageKey)} · {t(`taste.strength.${h.strength}` as MessageKey)}
                {h.stars ? ` · ${"★".repeat(h.stars)}` : ""}
                {h.flavors?.length ? ` · ${h.flavors.map((f) => t(`flavor.${f}` as MessageKey)).join(", ")}` : ""}
                {h.note ? ` · ${h.note}` : ""}
              </p>
            ))}
          </div>
        )}
      </Card>
    </section>
  );
});
