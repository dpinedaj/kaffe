import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { Sheet } from "../../shared/components/Sheet";
import type { BrewMethod } from "../lib/brewCatalogue";
import {
  grindersByBrand,
  grinderById,
  grindersForMethod,
  searchGrinders,
} from "../lib/grinders";
import { Info } from "../../shared/components/Info";
import { Short } from "../../shared/components/Short";

export function GrinderPicker({
  value,
  onChange,
  method,
  open: openProp,
  onOpenChange,
  hideTrigger = false,
}: {
  value?: string;
  onChange: (id: string | undefined) => void;
  method: BrewMethod;
  /** Controlled open state, for a picker opened from another control (the phone Grinder tile). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** No button of its own: something else opens it. */
  hideTrigger?: boolean;
}) {
  const { t } = useI18n();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = grinderById(value);
  const query = q.trim();
  const pool = useMemo(() => grindersForMethod(method), [method]);
  const espressoOnly = method === "espresso";
  const hits = useMemo(() => searchGrinders(query, pool), [query, pool]);
  const groups = useMemo(() => {
    if (query) return [];
    return grindersByBrand(pool);
  }, [query, pool]);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [open]);

  function pick(id: string | undefined) {
    onChange(id);
    setOpen(false);
    setQ("");
  }

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          aria-haspopup="dialog"
          className="min-h-6 w-full max-w-none truncate text-left text-[15px] font-medium text-accent-ink outline-none sm:max-w-[260px] sm:text-right"
          title={selected ? `${selected.brand} ${selected.name}` : undefined}
          onClick={() => setOpen(true)}
        >
          {selected ? `${selected.brand} ${selected.name}` : t("grinders.none")}
        </button>
      )}
      {open && (
        <Sheet onClose={() => setOpen(false)} labelledBy="grinder-picker-title">
          {(close) => (
            <>
              <div data-sheet-drag className="flex items-start justify-between gap-3 px-5 pt-3 pb-3">
                <div>
                  <h3 id="grinder-picker-title" className="text-[18px] font-semibold text-fg">
                    {t("grinders.label")}
                  </h3>
                  <div className="mt-0.5 text-[12px] leading-relaxed text-muted">
                    <Short
                      text={t(espressoOnly ? "grinders.nEspresso" : "grinders.n", { n: pool.length })}
                    />{" "}
                    <Info title={t("grinders.label")}>
                      <p>{t("grinders.pickerHelp")}</p>
                    </Info>
                  </div>
                </div>
                <button
                  type="button"
                  className="text-[15px] font-medium text-accent-ink"
                  onClick={close}
                >
                  {t("common.close")}
                </button>
              </div>
              <div className="px-5 pb-3">
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("grinders.searchPh")}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full rounded-xl bg-card2 px-3 py-2.5 text-[15px] text-fg outline-none placeholder:text-muted"
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
                <button
                  type="button"
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left ${
                    !value ? "bg-card2" : ""
                  }`}
                  onClick={() => pick(undefined)}
                >
                  <span className="text-[15px] text-fg">
                    {t("grinders.none")}
                  </span>
                  {!value && (
                    <span className="shrink-0 text-[13px] text-accent-ink">●</span>
                  )}
                </button>
                {query ? (
                  hits.length === 0 ? (
                    <p className="px-3 py-6 text-[13px] text-muted">
                      {t(
                        espressoOnly
                          ? "grinders.emptyEspresso"
                          : "grinders.empty",
                      )}
                    </p>
                  ) : (
                    hits.map((g) => (
                      <GrinderRow
                        key={g.id}
                        brand={g.brand}
                        name={g.name}
                        community={g.contributor}
                        active={g.id === value}
                        onClick={() => pick(g.id)}
                      />
                    ))
                  )
                ) : (
                  groups.map((group) => (
                    <div key={group.brand} className="mt-3">
                      <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        {group.brand}
                      </p>
                      {group.grinders.map((g) => (
                        <GrinderRow
                          key={g.id}
                          name={g.name}
                          community={g.contributor}
                          active={g.id === value}
                          onClick={() => pick(g.id)}
                        />
                      ))}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

function GrinderRow({
  brand,
  name,
  community,
  active,
  onClick,
}: {
  brand?: string;
  name: string;
  /** Contributor, for a grinder from community/grinders/. */
  community?: string;
  active: boolean;
  onClick: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`flex w-full items-baseline justify-between gap-3 rounded-xl px-3 py-2.5 text-left ${
        active ? "bg-card2" : ""
      }`}
      onClick={onClick}
    >
      <span className="min-w-0">
        {brand && (
          <span className="mr-1.5 text-[13px] text-muted">{brand}</span>
        )}
        <span className="text-[15px] text-fg">{name}</span>
        {community && (
          <span className="ml-1.5 text-[11px] text-muted">
            {t("grinders.community", { user: community })}
          </span>
        )}
      </span>
      {active && <span className="shrink-0 text-[13px] text-accent-ink">●</span>}
    </button>
  );
}
