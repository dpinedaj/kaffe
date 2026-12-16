import { lazy, Suspense, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel, originLabel, varietyLabel } from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { Card } from "../../shared/components/ui";
import { daysSinceRoast } from "../../shared/lib/storage";
import { FLAVORS, flavorById, originById, varietyById, type FlavorId } from "../../shared/lib/knowledge";
import { nextDial, sweetSpot } from "../lib/dialIn";
import { resolveGrindSetting } from "../lib/grinders";
import { TasteSummary, useBrewHeadline } from "./DialInParts";
import { lotOf, type Coffee } from "../lib/coffees";
import { dialSeries, journalForLot, type JournalEntry } from "../lib/journal";
import { drawdownHint } from "../lib/drawdownHint";
import { formatTimer } from "../lib/brewTimer";
import { Short } from "../../shared/components/Short";

// Recharts only loads when a coffee's dial-in is opened.
const DialInChart = lazy(() => import("./DialInChart"));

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
        <button type="button" className="ml-auto text-[12px] font-semibold text-accent-ink" aria-expanded={editing} onClick={() => setEditing(!editing)}>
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

function Detail({
  coffee,
  journal,
  onApply,
  onGoals,
}: {
  coffee: Coffee;
  journal: JournalEntry[];
  onApply: (c: Coffee, entry: JournalEntry, mode: { suggestion: boolean }) => void;
  onGoals: (c: Coffee, flavors: FlavorId[]) => void;
}) {
  const { t } = useI18n();
  const headline = useBrewHeadline();
  const rows = journalForLot(lotOf(coffee.id), journal);
  if (!rows.length)
    return (
      <div className="space-y-2 px-4 pb-3">
        <Goals coffee={coffee} tasted={new Set<FlavorId>()} onGoals={onGoals} />
        <p className="text-[12px] leading-relaxed text-muted">{t("journal.empty")}</p>
      </div>
    );
  const { points, grindUnit } = dialSeries(rows);
  const next = nextDial(rows);
  const sweet = sweetSpot(rows);
  const latest = rows[0];
  const draw = drawdownHint(rows);
  const bandSetting = resolveGrindSetting(latest.grinderId, latest.method, latest.grind);
  const band = bandSetting ? { lo: bandSetting.lo, hi: bandSetting.hi } : undefined;
  const aim = coffee.bag.flavors ?? [];
  const tasted = new Set(rows.flatMap((e) => e.taste?.flavors ?? []));
  const chip = "rounded-full px-2 py-0.5 text-[11px] font-medium";
  const pill = "rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-semibold text-accent-ink";

  const sentence = () => {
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

  return (
    <div className="space-y-3 px-4 pb-3">
      <div className="rounded-xl bg-card2 p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("journal.next")}</div>
        {next ? (
          <>
            <p className="mt-1 text-[13px] leading-relaxed text-fg">{sentence()}</p>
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

      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        {t("journal.title")} · {t("journal.brews", { n: rows.length })}
      </div>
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
            <button type="button" className="mt-1.5 text-[12px] font-semibold text-accent-ink" onClick={() => onApply(coffee, e, { suggestion: false })}>
              {t("journal.again")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Item({
  coffee,
  active,
  open,
  journal,
  onToggle,
  onPick,
  onStop,
  onApply,
  onGoals,
  onEdit,
  onArchive,
  onDelete,
}: {
  coffee: Coffee;
  active: boolean;
  open: boolean;
  journal: JournalEntry[];
  onToggle: () => void;
  onPick: () => void;
  onStop: () => void;
  onApply: (c: Coffee, entry: JournalEntry, mode: { suggestion: boolean }) => void;
  onGoals: (c: Coffee, flavors: FlavorId[]) => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const days = daysSinceRoast(coffee.bag.roastedOn);
  const origin = coffee.bag.originId ? originLabel(coffee.bag.originId, t, originById(coffee.bag.originId).name) : undefined;
  const variety =
    coffee.bag.varietyId && coffee.bag.varietyId !== "unknown"
      ? varietyLabel(coffee.bag.varietyId, t, varietyById(coffee.bag.varietyId).name)
      : undefined;
  const sub = [origin, variety, days != null ? t("coffees.days", { n: days }) : t("coffees.noDate")].filter(Boolean).join(" · ");
  const btn = "rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-medium";
  return (
    <div className="border-b border-line last:border-b-0">
      <div className="flex items-center gap-3 px-4 py-3">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onToggle} aria-expanded={open}>
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-medium text-fg">{coffee.name || t("brew.thisBag")}</span>
            {coffee.fromRoast && (
              <span className="shrink-0 rounded-full bg-card2 px-2 py-0.5 text-[10px] font-medium text-label">{t("coffees.fromRoast")}</span>
            )}
          </div>
          <div className="truncate text-[12px] text-muted">{sub}</div>
        </button>
        {active ? (
          <button
            type="button"
            className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-on-accent"
            onClick={onStop}
            aria-label={t("coffees.stopAria", { name: coffee.name })}
            title={t("coffees.stopAria", { name: coffee.name })}
          >
            {t("coffees.inUse")} ✕
          </button>
        ) : (
          <button type="button" className={`${btn} text-accent-ink`} onClick={onPick}>
            {t("coffees.use")}
          </button>
        )}
      </div>
      {open && (
        <>
          <div className="flex flex-wrap gap-2 px-4 pb-3">
            <button type="button" className={`${btn} text-accent-ink`} onClick={onEdit}>
              {t("coffees.edit")}
            </button>
            <button type="button" className={`${btn} text-label`} onClick={onArchive}>
              {coffee.archived ? t("coffees.unarchive") : t("coffees.archive")}
            </button>
            <button type="button" className={`${btn} text-red`} onClick={onDelete}>
              {t("coffees.delete")}
            </button>
          </div>
          <Detail coffee={coffee} journal={journal} onApply={onApply} onGoals={onGoals} />
        </>
      )}
    </div>
  );
}

/** The "My coffees" tab: saved bags, with archive (collapsed list) and each coffee's dial-in journal. */
export function MyCoffees({
  coffees,
  activeId,
  journal,
  onPick,
  onNew,
  onStop,
  onApply,
  onGoals,
  onEdit,
  onArchive,
  onDelete,
}: {
  coffees: Coffee[];
  activeId?: string;
  journal: JournalEntry[];
  onPick: (c: Coffee) => void;
  onNew: () => void;
  onStop: () => void;
  onApply: (c: Coffee, entry: JournalEntry, mode: { suggestion: boolean }) => void;
  onGoals: (c: Coffee, flavors: FlavorId[]) => void;
  onEdit: (c: Coffee) => void;
  onArchive: (c: Coffee) => void;
  onDelete: (c: Coffee) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const live = coffees.filter((c) => !c.archived);
  const archived = coffees.filter((c) => c.archived);
  const render = (c: Coffee) => (
    <Item
      key={c.id}
      coffee={c}
      active={c.id === activeId}
      open={open === c.id}
      journal={journal}
      onToggle={() => setOpen(open === c.id ? null : c.id)}
      onPick={() => {
        setOpen(c.id);
        onPick(c);
      }}
      onStop={onStop}
      onApply={onApply}
      onGoals={onGoals}
      onEdit={() => onEdit(c)}
      onArchive={() => onArchive(c)}
      onDelete={() => onDelete(c)}
    />
  );
  return (
    <div>
      <button type="button" className="mb-2 rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-accent-ink" onClick={onNew}>
        {t("coffees.new")}
      </button>
      {coffees.length === 0 ? (
        <Card className="p-4">
          <p className="text-[13px] leading-relaxed text-muted">{t("coffees.empty")}</p>
        </Card>
      ) : (
        <Card>{live.map(render)}</Card>
      )}
      {archived.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            className="px-1 text-[12px] font-medium text-muted"
            aria-expanded={showArchived}
            onClick={() => setShowArchived(!showArchived)}
          >
            {showArchived ? "▾" : "▸"} {t("coffees.archived", { n: archived.length })}
          </button>
          {showArchived && <Card className="mt-1">{archived.map(render)}</Card>}
        </div>
      )}
      <div className="mt-2 px-1 text-[12px] leading-relaxed text-muted"><Short text={t("coffees.help")} /></div>
    </div>
  );
}
