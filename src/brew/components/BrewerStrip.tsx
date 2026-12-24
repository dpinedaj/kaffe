import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { Explain } from "../../shared/components/Explain";
import { defText } from "../../i18n/labels";
import { BREW_METHODS, type BrewMethod } from "../lib/brewCatalogue";
import { stripBrewers } from "../lib/recentBrewers";
import { BrewIcon } from "./BrewIcon";

const GROUPS: { key: MessageKey; families: string[] }[] = [
  { key: "brew.family.pour", families: ["pour"] },
  { key: "brew.family.immersion", families: ["immersion", "hybrid", "cupping"] },
  { key: "brew.family.pressure", families: ["pressure"] },
  { key: "brew.family.cold", families: ["cold"] },
];
/** Recent brewers shown as chips on the card, besides the one in use. */
const CHIPS = 5;

/** Every brewer, grouped by family (the card's popover and the phone Brewer sheet). */
export function AllBrewersGrid({ method, onPick }: { method: BrewMethod; onPick: (id: BrewMethod) => void }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      {GROUPS.map((g) => {
        const list = BREW_METHODS.filter((m) => g.families.includes(m.family));
        if (list.length === 0) return null;
        return (
          <div key={g.key}>
            <div className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{t(g.key)}</div>
            <div className="grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-3 sm:grid-cols-4">
              {list.map((m) => {
                const on = m.id === method;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onPick(m.id)}
                    className={`flex min-h-10 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-semibold ${
                      on ? "bg-accent-soft text-fg ring-2 ring-accent ring-inset" : "bg-card text-label"
                    }`}
                  >
                    <BrewIcon id={m.id} className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 truncate">{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Wide screens: the Brewer card. The brewer in use, recent brewers as chips, the rest in an "All" popover. */
export function BrewerCard({
  method,
  recent,
  onPick,
}: {
  method: BrewMethod;
  recent: BrewMethod[];
  /** `fromAll`: picked in the popover (it then moves into the recent chips). */
  onPick: (id: BrewMethod, fromAll: boolean) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const chips = stripBrewers(recent, method).filter((id) => id !== method).slice(0, CHIPS);
  const info = BREW_METHODS.find((m) => m.id === method);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      moreBtn.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex min-h-0 min-w-0 flex-1 flex-col" data-testid="brewer-card" data-brewer={info?.name}>
      <div className="flex items-center gap-1.5">
        <h3 className="text-[17px] font-semibold text-fg">{t("brew.brewer")}</h3>
        {info && (
          <Explain title={info.name}>
            <p>{defText(`methodBlurb.${info.id}` as MessageKey, t, info.blurb)}</p>
          </Explain>
        )}
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2">
        <BrewIcon id={method} className="h-7 w-7 shrink-0 text-accent-ink" />
        <span className="truncate text-[28px] leading-tight font-bold tracking-tight">{info?.name ?? method}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {chips.map((id) => {
          const m = BREW_METHODS.find((x) => x.id === id);
          if (!m) return null;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={false}
              onClick={() => onPick(id, false)}
              className="flex min-h-8 min-w-0 items-center justify-center rounded-xl bg-card2 px-2 text-[12px] font-semibold text-label ring-1 ring-line ring-inset"
            >
              <span className="truncate">{m.name}</span>
            </button>
          );
        })}
        <button
          ref={moreBtn}
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-8 items-center justify-center rounded-xl border border-dashed border-line px-2 text-[12px] font-semibold text-accent-ink"
        >
          {t("brew.allN", { n: BREW_METHODS.length })} <span aria-hidden="true">&nbsp;›</span>
        </button>
      </div>
      <div className="mt-auto pt-2 text-[12px] text-muted">{t("brew.recentFirst")}</div>
      {open && (
        <div
          role="dialog"
          aria-label={t("brew.allBrewers")}
          className="popover absolute top-full left-0 z-30 mt-2 w-[min(38rem,calc(100vw-8rem))] rounded-2xl bg-card2 p-4 shadow-2xl ring-1 ring-line"
        >
          <p className="mb-2 text-[13px] font-semibold text-fg">{t("brew.allBrewers")}</p>
          <AllBrewersGrid
            method={method}
            onPick={(id) => {
              onPick(id, true);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
