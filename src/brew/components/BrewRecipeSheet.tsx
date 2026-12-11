import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel } from "../../i18n/labels";
import { DraftNumber } from "../../shared/components/ui";
import { TechniqueMotion } from "./TechniqueMotion";
import { BREW_METHODS, type BrewMethod, type BrewStep } from "../lib/brewCatalogue";
import {
  GRIND_OPTIONS,
  moveStep,
  type UserBrewRecipe,
} from "../lib/brewRecipes";

export default function BrewRecipeSheet({
  draft,
  basedOn,
  onClose,
  onSave,
  onDelete,
}: {
  draft: UserBrewRecipe;
  basedOn?: string;
  onClose: () => void;
  onSave: (recipe: UserBrewRecipe) => void;
  onDelete?: (id: string) => void;
}) {
  const { t } = useI18n();
  const [rec, setRec] = useState(draft);
  const saved = Boolean(onDelete);

  useEffect(() => {
    setRec(draft);
  }, [draft]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function patch(partial: Partial<UserBrewRecipe>) {
    setRec((prev) => ({ ...prev, ...partial }));
  }

  const listRef = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState<number | null>(null);

  useEffect(() => {
    if (moved == null) return;
    const id = window.setTimeout(() => setMoved(null), 700);
    return () => window.clearTimeout(id);
  }, [moved]);

  /** Move a step and keep the focus on the card that moved, so repeated taps keep moving it. */
  function move(from: number, to: number) {
    setRec((prev) => ({ ...prev, steps: moveStep(prev.steps, from, to) }));
    setMoved(to);
    const dir = to < from ? "up" : "down";
    requestAnimationFrame(() => {
      const card = listRef.current?.querySelector<HTMLElement>(`[data-step="${to}"]`);
      card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const button = card?.querySelector<HTMLButtonElement>(`[data-move="${dir}"]`);
      (button && !button.disabled ? button : card?.querySelector<HTMLButtonElement>("[data-move]"))?.focus();
    });
  }

  function patchStep(i: number, partial: Partial<BrewStep>) {
    setRec((prev) => ({
      ...prev,
      // Moving a step makes its stored pour window stale: let the timer treat it as a plain card from then on.
      steps: prev.steps.map((s, j) => {
        if (j !== i) return s;
        const next = { ...s, ...partial };
        if (partial.at != null && partial.at !== s.at) delete next.pourEndS;
        return next;
      }),
    }));
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Close" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-card pb-[env(safe-area-inset-bottom)] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div>
            <h3 className="text-[18px] font-semibold text-white">{saved ? t("sheet.edit") : t("sheet.new")}</h3>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
              {saved
                ? t("sheet.savedHelp")
                : basedOn
                  ? t("sheet.basedOn", { name: basedOn })
                  : t("sheet.blankHelp")}
            </p>
          </div>
          <button type="button" className="text-[15px] font-medium text-blue" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-4">
          <label className="block">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.name")}</span>
            <input
              value={rec.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder={t("sheet.namePh")}
              className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none placeholder:text-muted"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.method")}</span>
              <select
                value={rec.method}
                onChange={(e) => {
                  const method = e.target.value as BrewMethod;
                  patch(method === "espresso" ? { method } : { method, gaggiuino: undefined });
                }}
                className="mt-1 w-full appearance-none rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none"
              >
                {BREW_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.origin")}</span>
              <input
                value={rec.origin}
                onChange={(e) => patch({ origin: e.target.value })}
                className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.flavor")}</span>
            <input
              value={rec.flavor}
              onChange={(e) => patch({ flavor: e.target.value })}
              placeholder={t("sheet.flavorPh")}
              className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none placeholder:text-muted"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.how")}</span>
            <input
              value={rec.mechanic}
              onChange={(e) => patch({ mechanic: e.target.value })}
              placeholder={t("sheet.howPh")}
              className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none placeholder:text-muted"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Num label={t("sheet.dose")} value={rec.coffeeG} onChange={(n) => patch({ coffeeG: n })} step={0.5} />
            <Num label={t("sheet.ratio")} value={rec.ratioN} onChange={(n) => patch({ ratioN: n })} step={0.1} />
            <Num label={t("sheet.temp")} value={rec.wantedC} onChange={(n) => patch({ wantedC: n })} step={1} />
            <Num label={t("sheet.time")} value={rec.timeS} onChange={(n) => patch({ timeS: n })} step={1} />
          </div>
          <label className="block">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.grind")}</span>
            <select
              value={rec.grind}
              onChange={(e) => patch({ grind: e.target.value as UserBrewRecipe["grind"] })}
              className="mt-1 w-full appearance-none rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none"
            >
              {GRIND_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {grindLabel(g, t)}
                </option>
              ))}
            </select>
          </label>
          {rec.method === "espresso" && (
            <label className="block">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.gaggiuino")}</span>
              <input
                value={rec.gaggiuino ?? ""}
                onChange={(e) => patch({ gaggiuino: e.target.value || undefined })}
                placeholder="Adaptive for Light Roast"
                className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none placeholder:text-muted"
              />
            </label>
          )}
          {rec.forkedFrom && <p className="text-[12px] text-muted">{t("sheet.forked", { name: rec.forkedFrom })}</p>}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("sheet.steps")}</span>
              <button
                type="button"
                className="text-[13px] font-medium text-blue"
                onClick={() =>
                  patch({
                    steps: [...rec.steps, { at: "", title: t("sheet.stepDefault"), detail: "" }],
                  })
                }
              >
                {t("sheet.addStep")}
              </button>
            </div>
            <div ref={listRef} className="space-y-2">
              {rec.steps.map((step, i) => (
                <div
                  key={i}
                  data-step={i}
                  className={`rounded-2xl bg-card2 p-3 motion-safe:transition-shadow motion-safe:duration-300 ${
                    moved === i ? "ring-2 ring-blue" : ""
                  }`}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <input
                      value={step.at}
                      onChange={(e) => patchStep(i, { at: e.target.value })}
                      placeholder="0:00"
                      className="w-20 bg-transparent text-[13px] font-semibold text-blue outline-none"
                    />
                    <input
                      value={step.title}
                      onChange={(e) => patchStep(i, { title: e.target.value })}
                      placeholder={t("sheet.stepTitle")}
                      className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-white outline-none"
                    />
                    {rec.steps.length > 1 && (
                      <div className="flex shrink-0 items-center rounded-lg bg-card">
                        <button
                          type="button"
                          data-move="up"
                          className="flex h-7 w-7 items-center justify-center text-blue disabled:text-muted/40"
                          disabled={i === 0}
                          onClick={() => move(i, i - 1)}
                          aria-label={t("sheet.moveUp")}
                          title={t("sheet.moveUp")}
                        >
                          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 10l4-4 4 4" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          data-move="down"
                          className="flex h-7 w-7 items-center justify-center text-blue disabled:text-muted/40"
                          disabled={i === rec.steps.length - 1}
                          onClick={() => move(i, i + 1)}
                          aria-label={t("sheet.moveDown")}
                          title={t("sheet.moveDown")}
                        >
                          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 6l4 4 4-4" />
                          </svg>
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      className="shrink-0 text-[12px] text-muted"
                      onClick={() => patch({ steps: rec.steps.filter((_, j) => j !== i) })}
                    >
                      {t("sheet.remove")}
                    </button>
                  </div>
                  <textarea
                    value={step.detail}
                    onChange={(e) => patchStep(i, { detail: e.target.value })}
                    rows={2}
                    className="w-full resize-none bg-transparent text-[13px] leading-relaxed text-label outline-none"
                    placeholder={t("sheet.stepDetail")}
                  />
                  {step.motion && <TechniqueMotion motion={step.motion} method={rec.method} />}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
          {onDelete ? (
            <button type="button" className="text-[14px] font-medium text-orange" onClick={() => onDelete(rec.id)}>
              {t("common.delete")}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className="rounded-xl px-3 py-2 text-[14px] text-muted" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="rounded-xl bg-blue px-4 py-2 text-[14px] font-semibold text-white"
              onClick={() => onSave({ ...rec, name: rec.name.trim() || "Untitled" })}
            >
              {saved ? t("common.save") : t("common.create")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
  step,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step: number;
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      <DraftNumber
        value={value}
        step={step}
        onChange={onChange}
        className="mt-1 w-full rounded-xl bg-card2 px-3 py-2 text-[15px] text-white outline-none"
      />
    </label>
  );
}
