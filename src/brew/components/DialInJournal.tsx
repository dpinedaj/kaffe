import { lazy, Suspense, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel } from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { FLAVORS, flavorById, type FlavorId } from "../../shared/lib/knowledge";
import { Short } from "../../shared/components/Short";
import { nextDial, nextMove, sweetSpot, type NextDial } from "../lib/dialIn";
import { resolveGrindSetting } from "../lib/grinders";
import { lotOf, type Coffee } from "../lib/coffees";
import { dialSeries, journalForLot, type JournalEntry } from "../lib/journal";
import { drawdownHint } from "../lib/drawdownHint";
import { formatTimer } from "../lib/brewTimer";
import { TasteSummary, useBrewHeadline } from "./DialInParts";

// Recharts only loads when a coffee's dial-in is opened.
const DialInChart = lazy(() => import("./DialInChart"));

/** Same colours as the chart's dots. */
export const TASTE_DOT = { sour: "bg-orange", balanced: "bg-green", bitter: "bg-purple" } as const;

/** The journal's full next-brew sentence: "Go to 23 clicks (from 24), ratio 1:16.5". */
export function useNextSentence() {
  const { t } = useI18n();
  return (next: NextDial | undefined): string => {
    if (!next) return "";
    const g = next.grind;
    const grind =
      g.kind === "setting"
        ? g.direction === "same"
          ? t(g.clicks ? "journal.sg.keepClicks" : "journal.sg.keep", { to: g.toLabel })
          : t(g.clicks ? "journal.sg.goClicks" : "journal.sg.go", { to: g.toLabel, from: g.fromLabel })
        : g.direction === "same"
          ? t("journal.sg.keepWord", { grind: grindLabel(g.toGrind, t) })
          : t(g.direction === "finer" ? "journal.sg.finer" : "journal.sg.coarser", { grind: grindLabel(g.toGrind, t) });
    const bracket = next.basis === "bracket" ? t("journal.sg.bracket") : "";
    return `${grind}${bracket}, ${t("journal.sg.ratio", { ratio: next.ratio.to })}`;
  };
}

/** The short form for a card: "1 click finer", "grind coarser · 1:16.5". */
export function useNextShort() {
  const { t } = useI18n();
  return (next: NextDial): string => {
    const m = nextMove(next);
    const finer = m.grind === "finer";
    const grind =
      m.grind === "keep"
        ? t("dial.keep")
        : m.clicks === 1
          ? t(finer ? "dial.clickFiner" : "dial.clickCoarser")
          : m.clicks
            ? t(finer ? "dial.clicksFiner" : "dial.clicksCoarser", { n: m.clicks })
            : t(finer ? "dial.finer" : "dial.coarser");
    return m.ratio != null ? `${grind} · 1:${m.ratio}` : grind;
  };
}

/** The last cups of a coffee, oldest first, as sour / balanced / bitter dots (rows newest first). */
export function CupDots({ rows, max = 5, size = "h-3.5 w-3.5" }: { rows: JournalEntry[]; max?: number; size?: string }) {
  const { t } = useI18n();
  const cups = rows.slice(0, max).reverse();
  const word = (e: JournalEntry) => (e.taste ? t(`taste.balance.${e.taste.balance}` as MessageKey) : t("journal.untasted"));
  return (
    <div
      role="img"
      data-testid="dial-dots"
      aria-label={t("dial.dots", { n: cups.length, list: cups.map(word).join(", ") })}
      className="flex items-center gap-2"
    >
      {cups.map((e) => (
        <span
          key={e.at}
          data-taste={e.taste?.balance ?? "none"}
          className={`${size} shrink-0 rounded-full ${e.taste ? TASTE_DOT[e.taste.balance] : "border border-muted"}`}
        />
      ))}
    </div>
  );
}

/** The coffee's flavour goals ("I want"), editable in place: changing them re-picks the recipe for the next cup. */
function Goals({ coffee, tasted, onGoals }: { coffee: Coffee; tasted: Set<FlavorId>; onGoals: (c: Coffee, flavors: FlavorId[]) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const aim = coffee.bag.flavors ?? [];
  const chip = "rounded-full px-2.5 py-1 text-[12px] font-medium";
  function toggle(id: FlavorId) {
    const next = aim.includes(id) ? aim.filter((f) => f !== id) : [...aim, id].slice(-2);
    onGoals(coffee, next);
  }
  return (
    <div>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("journal.aiming")}</span>
        <span className="text-[11px] text-muted">{aim.length}/2</span>
        <button type="button" className="ml-auto min-h-6 text-[12px] font-semibold text-accent-ink" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? t("coffees.done") : t("journal.goalsEdit")}
        </button>
      </div>
      {editing ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {FLAVORS.map((f) => {
              const on = aim.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(f.id)}
                  className={`${chip} ${on ? "bg-accent text-on-accent" : "bg-card2 text-label"}`}
                >
                  {f.icon} {t(`flavor.${f.id}` as MessageKey)}
                </button>
              );
            })}
          </div>
          <div className="mt-1 text-[11px] leading-relaxed text-muted"><Short text={t("journal.goalsHelp")} /></div>
        </>
      ) : aim.length ? (
        <div className="flex flex-wrap gap-1.5">
          {aim.map((f) => (
            <span key={f} className={`${chip} ${tasted.has(f) ? "bg-green/25 text-green" : "bg-card2 text-label"}`}>
              {flavorById(f).icon} {t(`flavor.${f}` as MessageKey)}
              {tasted.has(f) ? " ✓" : ""}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[12px] text-muted">{t("journal.goalsNone")}</p>
      )}
    </div>
  );
}

/** One coffee's dial-in: the next brew (with Use), the chart, the goals and every cup. My coffees and the All cups sheet. */
export function DialInDetail({
  coffee,
  journal,
  onApply,
  onGoals,
  showCount = true,
  card,
}: {
  coffee: Coffee;
  journal: JournalEntry[];
  onApply: (c: Coffee, entry: JournalEntry, mode: { suggestion: boolean }) => void;
  onGoals: (c: Coffee, flavors: FlavorId[]) => void;
  /** The "Dial-in · N brews" line (the All cups sheet has it in its title). */
  showCount?: boolean;
  /** The page's own number for this coffee, when the cups' lesson is on it. */
  card?: { grinderId?: string; to: string; from: string };
}) {
  const { t } = useI18n();
  const headline = useBrewHeadline();
  const sentence = useNextSentence();
  const rows = journalForLot(lotOf(coffee.id), journal);
  if (!rows.length)
    return (
      <div className="space-y-2 px-4 pb-3">
        <Goals coffee={coffee} tasted={new Set<FlavorId>()} onGoals={onGoals} />
        <p className="text-[12px] leading-relaxed text-muted">{t("journal.empty")}</p>
      </div>
    );
  const { points, grindUnit } = dialSeries(rows);
  const learned = nextDial(rows);
  // The card on the page adds the cups' lesson to today's setting. When that setting has changed since the cup,
  // the sentence names the card's number, so the two never disagree.
  const g = learned?.grind;
  const next =
    learned && card && g?.kind === "setting" && learned.from.grinderId === card.grinderId && g.toLabel !== card.to
      ? { ...learned, grind: { ...g, toLabel: card.to, fromLabel: card.from } }
      : learned;
  const sweet = sweetSpot(rows);
  const latest = rows[0];
  const draw = drawdownHint(rows);
  const bandSetting = resolveGrindSetting(latest.grinderId, latest.method, latest.grind);
  const band = bandSetting ? { lo: bandSetting.lo, hi: bandSetting.hi } : undefined;
  const aim = coffee.bag.flavors ?? [];
  const tasted = new Set(rows.flatMap((e) => e.taste?.flavors ?? []));
  const chip = "rounded-full px-2 py-0.5 text-[11px] font-medium";
  const pill = "rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-semibold text-accent-ink";

  return (
    <div className="space-y-3 px-4 pb-3">
      <div className="rounded-xl bg-card2 p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("journal.next")}</div>
        {next ? (
          <>
            <p className="mt-1 text-[13px] leading-relaxed text-fg">{sentence(next)}</p>
            <button type="button" className={`mt-2 ${pill} bg-card`} onClick={() => onApply(coffee, next.from, { suggestion: true })}>
              {t("journal.use")}
            </button>
          </>
        ) : (
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{t("journal.nextNone")}</p>
        )}
        {draw && (
          <p className="mt-2 text-[12px] leading-relaxed text-label" data-testid="drawdown-hint">
            {t(draw.direction === "coarser" ? "journal.drawLong" : "journal.drawShort", {
              actual: formatTimer(draw.actualS),
              expected: formatTimer(draw.expectedS),
            })}
          </p>
        )}
      </div>

      <Goals coffee={coffee} tasted={tasted} onGoals={onGoals} />

      {showCount && (
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t("journal.title")} · {t("journal.brews", { n: rows.length })}
        </div>
      )}
      {points.length > 1 && (
        <Suspense fallback={<div className="h-[220px]" />}>
          <DialInChart points={points} grindUnit={grindUnit} next={next} band={band} sweet={sweet} />
        </Suspense>
      )}
      <div className="text-[11px] leading-relaxed text-muted"><Short text={t("journal.chartHelp")} /></div>
      <ul className="space-y-2">
        {rows.map((e) => (
          <li key={e.at} className="rounded-xl bg-card2/60 p-2.5 text-[12px] leading-relaxed text-label">
            <div>{headline(e)}</div>
            {e.actual && (
              <div className="text-label" data-testid="actual-brew">
                {t("journal.actual", { dose: e.actual.doseG, water: e.actual.waterG, ratio: e.actual.ratio, time: formatTimer(e.actual.timeS) })}
                {e.timeS ? t("journal.actualRecipe", { time: formatTimer(e.timeS) }) : ""}
                {e.actual.drawdownS != null ? t("journal.actualDraw", { draw: formatTimer(e.actual.drawdownS) }) : ""}
              </div>
            )}
            <div className="text-muted">
              <TasteSummary entry={e} withFlavors={false} />
            </div>
            {e.extract && (
              <div className="text-label" data-testid="journal-extract">
                {t("journal.extract", { ey: e.extract.ey.toFixed(1), tds: e.extract.tds.toFixed(2) })}
              </div>
            )}
            {e.taste?.flavors?.length ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {e.taste.flavors.map((f) => (
                  <span key={f} className={`${chip} ${aim.includes(f) ? "bg-green/25 text-green" : "bg-card text-label"}`}>
                    {t(`flavor.${f}` as MessageKey)}
                  </span>
                ))}
              </div>
            ) : null}
            {e.goals?.length ? (
              <div className="mt-1 text-muted">
                {t("journal.goals", { goals: e.goals.map((f) => t(`flavor.${f}` as MessageKey)).join(", ") })}
              </div>
            ) : null}
            {e.taste?.note && <div className="mt-1 italic text-muted">“{e.taste.note}”</div>}
            <button type="button" className="mt-1.5 min-h-6 text-[12px] font-semibold text-accent-ink" onClick={() => onApply(coffee, e, { suggestion: false })}>
              {t("journal.again")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
