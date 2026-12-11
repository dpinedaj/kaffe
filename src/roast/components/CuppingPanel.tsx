import { useState } from "react";
import { Short } from "../../shared/components/Short";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { roastDateFor } from "../../shared/lib/storage";
import {
  attrsFor,
  CATA_DESCRIPTORS,
  MAX_CUPS,
  ratingRange,
  ratingSum,
  type CataDescriptor,
  type CuppingAttr,
  type CuppingEntry,
  type CuppingKind,
} from "../lib/cupping";

const INPUT = "rounded-md bg-card2 px-2 py-1 text-[12px] text-white outline-none placeholder:text-muted";

/** Cupping (SCA CVA descriptive + affective) for one roast. Shows raw ratings; no computed score. */
export function CuppingPanel({
  roastId,
  entries,
  onChange,
}: {
  roastId: string;
  entries: CuppingEntry[];
  onChange: (next: CuppingEntry[]) => void;
}) {
  const { t } = useI18n();
  const mine = entries.filter((e) => e.roastId === roastId);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CuppingKind>("descriptive");
  const [ratings, setRatings] = useState<Partial<Record<CuppingAttr, number>>>({});
  const [descriptors, setDescriptors] = useState<CataDescriptor[]>([]);
  const [on, setOn] = useState(roastDateFor(0));
  const [nonUniform, setNonUniform] = useState(0);
  const [defective, setDefective] = useState(0);
  const [note, setNote] = useState("");
  const [lo, hi] = ratingRange(kind);
  const filled = Object.keys(ratings).length > 0;

  function save() {
    if (!filled) return;
    const entry: CuppingEntry = {
      id: crypto.randomUUID(),
      roastId,
      cuppedOn: on,
      kind,
      ratings,
      ...(kind === "descriptive" && descriptors.length ? { descriptors } : {}),
      ...(kind === "affective" ? { nonUniform, defective } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    onChange([entry, ...entries]);
    setRatings({});
    setDescriptors([]);
    setNote("");
    setOpen(false);
  }

  return (
    <div className="mt-2 text-[12px]">
      <div className="flex flex-wrap items-center gap-2 text-muted">
        <span>{t("cupping.title")}</span>
        {mine.length > 0 && <span>{t("cupping.count", { n: mine.length })}</span>}
        <button type="button" className="text-blue" onClick={() => setOpen(!open)}>
          {open ? t("library.less") : t("cupping.add")}
        </button>
      </div>
      {mine.map((c) => (
        <div key={c.id} className="mt-1 flex items-start justify-between gap-2 text-label">
          <span>
            {c.cuppedOn} · {t(`cupping.kind.${c.kind}` as MessageKey)} ·{" "}
            {attrsFor(c.kind)
              .filter((a) => c.ratings[a] !== undefined)
              .map((a) => `${t(`cupping.attr.${a}` as MessageKey)} ${c.ratings[a]}`)
              .join(", ")}{" "}
            · {t("cupping.sum", { n: ratingSum(c) })}
            {c.descriptors?.length ? ` · ${c.descriptors.map((d) => t(`cupping.cata.${d}` as MessageKey)).join(", ")}` : ""}
            {c.nonUniform || c.defective ? ` · ${t("cupping.cupsFlagged", { u: c.nonUniform ?? 0, d: c.defective ?? 0 })}` : ""}
            {c.note ? ` · ${c.note}` : ""}
          </span>
          <button
            type="button"
            aria-label={t("common.delete")}
            className="shrink-0 text-muted"
            onClick={() => onChange(entries.filter((e) => e.id !== c.id))}
          >
            ×
          </button>
        </div>
      ))}
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-card2/40 p-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as CuppingKind);
                setRatings({});
              }}
              className={INPUT}
              aria-label={t("cupping.form")}
            >
              <option value="descriptive">{t("cupping.kind.descriptive")}</option>
              <option value="affective">{t("cupping.kind.affective")}</option>
            </select>
            <input type="date" value={on} onChange={(e) => setOn(e.target.value)} aria-label={t("cupping.date")} className={INPUT} />
          </div>
          <div className="text-muted">
            <Short text={t(kind === "descriptive" ? "cupping.helpDescriptive" : "cupping.helpAffective")} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {attrsFor(kind).map((a) => (
              <label key={a} className="flex flex-col gap-1">
                <span className="text-muted">
                  {t(`cupping.attr.${a}` as MessageKey)} ({lo}–{hi})
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={lo}
                  max={hi}
                  step={1}
                  value={ratings[a] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    setRatings((prev) => {
                      const next = { ...prev };
                      const n = Number(v);
                      if (v === "" || !Number.isFinite(n)) delete next[a];
                      else next[a] = Math.min(hi, Math.max(lo, Math.round(n)));
                      return next;
                    });
                  }}
                  className={INPUT}
                />
              </label>
            ))}
          </div>
          {kind === "descriptive" ? (
            <div className="flex flex-wrap gap-1">
              {CATA_DESCRIPTORS.map((d) => {
                const picked = descriptors.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => setDescriptors(picked ? descriptors.filter((x) => x !== d) : [...descriptors, d])}
                    className={`rounded-md px-2 py-1 ${picked ? "bg-blue text-white" : "bg-card2 text-muted"}`}
                  >
                    {t(`cupping.cata.${d}` as MessageKey)}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-muted">
                {t("cupping.nonUniform")}
                <input type="number" min={0} max={MAX_CUPS} value={nonUniform} onChange={(e) => setNonUniform(Math.min(MAX_CUPS, Math.max(0, Math.round(Number(e.target.value) || 0))))} className={`${INPUT} w-14`} />
              </label>
              <label className="flex items-center gap-2 text-muted">
                {t("cupping.defective")}
                <input type="number" min={0} max={MAX_CUPS} value={defective} onChange={(e) => setDefective(Math.min(MAX_CUPS, Math.max(0, Math.round(Number(e.target.value) || 0))))} className={`${INPUT} w-14`} />
              </label>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("cupping.notePh")}
              aria-label={t("cupping.notePh")}
              className={`${INPUT} min-w-0 flex-1`}
            />
            <button
              type="button"
              disabled={!filled}
              onClick={save}
              className="rounded-md bg-blue px-3 py-1 font-medium text-white disabled:opacity-40"
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
