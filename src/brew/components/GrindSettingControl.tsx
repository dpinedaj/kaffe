import { useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { correctionFor, finestSetting, formatSetting, parseSetting, snapSetting, type Correction, type GrindSetting } from "../lib/grinders";
import { stepped } from "./grindText";

/**
 * "Your setting": the number on the person's grinder. `base` is this brew's setting without the cups' lesson, so
 * the field shows what is kept for the mill; `lesson` is the line about why the big number differs, if it does.
 */
export function GrindSettingControl({
  base,
  current,
  compact,
  last,
  methodName,
  lesson,
  restore,
  onNudge,
  onSet,
  onUse,
}: {
  base: GrindSetting;
  current: Correction;
  /** Mouse-sized targets, for the computer. */
  compact: boolean;
  last: boolean;
  methodName: string;
  lesson?: string;
  /** Right after "Use": the number that was there, and how to bring it back. */
  restore?: { value: string; run: () => void };
  onNudge: (dir: -1 | 1) => void;
  onSet: (next: Correction) => void;
  onUse: () => void;
}) {
  const { t } = useI18n();
  const { grinder } = base;
  const fmt = (v: number) => formatSetting(v, grinder.kind, grinder);
  const at = snapSetting(base.at, grinder.kind);
  const value = fmt(base.at);
  const kaffe = fmt(base.kaffe);
  const corrected = value !== kaffe;
  const clicks = grinder.kind === "clicks";
  const [draft, setDraft] = useState<string>();

  const floor = finestSetting(grinder);
  const atFloor = at <= floor;
  const finer = fmt(stepped(base, current, -1));
  const coarser = fmt(stepped(base, current, 1));

  function commit() {
    if (draft == null) return;
    setDraft(undefined);
    const typed = parseSetting(draft, grinder);
    if (typed == null) return;
    // What is already there is not a new correction.
    if (fmt(Math.max(floor, snapSetting(typed, grinder.kind))) !== value) onSet(correctionFor(base, typed));
  }
  function nudge(dir: -1 | 1) {
    setDraft(undefined);
    onNudge(dir);
  }

  const button = `shrink-0 rounded-full bg-card2 text-[18px] text-fg disabled:opacity-30 ${compact ? "h-8 w-8" : "h-11 w-11"}`;
  const link = `my-[-4px] ml-2 inline-block px-1 align-middle text-[13px] font-semibold text-accent-ink ${
    compact ? "min-h-6" : "!my-[-14px] min-h-11"
  }`;
  const outside = corrected && (at < base.lo || at > base.hi);
  const notes: ReactNode[] = [];
  if (lesson) notes.push(lesson);
  if (atFloor && grinder.minSafe != null) notes.push(t("grinders.safeStop", { n: value }));
  if (corrected) notes.push(t("grinders.suggests", { n: kaffe }));
  else if (restore) notes.push(t("grinders.back", { n: kaffe }));
  else if (!notes.length) notes.push(t("grinders.kaffeNumber"));

  return (
    <div data-testid="grind-setting" className={`px-4 pt-2 pb-2.5 ${last ? "" : "border-b border-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] leading-snug text-fg" aria-hidden="true">
          {t("grinders.yourSetting")}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={t(clicks ? "grinders.finerClick" : "grinders.finerStep", { n: finer })}
            disabled={atFloor}
            onClick={() => nudge(-1)}
            className={button}
          >
            −
          </button>
          <input
            role="spinbutton"
            inputMode={grinder.kind === "clicks" || grinder.kind === "niche" ? "numeric" : "text"}
            autoComplete="off"
            aria-label={t(clicks ? "grinders.fieldClicks" : "grinders.field")}
            aria-valuenow={at}
            aria-valuetext={value}
            value={draft ?? value}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              else if (e.key === "ArrowUp") {
                e.preventDefault();
                nudge(1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (!atFloor) nudge(-1);
              }
            }}
            className={`w-16 rounded-xl border border-line bg-transparent text-center text-[17px] font-bold text-fg tabular-nums ${compact ? "h-8" : "h-11"}`}
          />
          <button type="button" aria-label={t(clicks ? "grinders.coarserClick" : "grinders.coarserStep", { n: coarser })} onClick={() => nudge(1)} className={button}>
            +
          </button>
        </div>
      </div>
      <div role="status" className="mt-1.5 text-[12px] leading-[1.45] text-muted">
        {outside && (
          <>
            <span className="mb-1 inline-block rounded-full border border-orange px-2.5 py-0.5 font-semibold text-fg">
              {t("grinders.pastRange", { method: methodName, lo: fmt(base.lo), hi: fmt(base.hi) })}
            </span>
            <br />
          </>
        )}
        {notes.map((note, i) => (
          <span key={i}>{i ? " " : ""}{note}</span>
        ))}
        {corrected ? (
          <button type="button" className={link} onClick={onUse}>
            {t("grinders.use", { n: kaffe })}
          </button>
        ) : (
          restore && (
            <button type="button" className={link} onClick={restore.run}>
              {t("grinders.restore", { n: restore.value })}
            </button>
          )
        )}
      </div>
    </div>
  );
}
