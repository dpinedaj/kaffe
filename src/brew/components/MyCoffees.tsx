import { lazy, Suspense, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel, originLabel, varietyLabel } from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { Card } from "../../shared/components/ui";
import { daysSinceRoast } from "../../shared/lib/storage";
import { originById, varietyById } from "../../shared/lib/knowledge";
import { METHOD_NAME } from "../lib/brewCatalogue";
import { lotOf, type Coffee } from "../lib/coffees";
import { dialSeries, journalForLot, type JournalEntry } from "../lib/journal";

// Recharts only loads when a coffee's dial-in is opened.
const DialInChart = lazy(() => import("./DialInChart"));

function Detail({ coffee, journal }: { coffee: Coffee; journal: JournalEntry[] }) {
  const { t, locale } = useI18n();
  const rows = journalForLot(lotOf(coffee.id), journal);
  if (!rows.length) return <p className="px-4 pb-3 text-[12px] leading-relaxed text-muted">{t("journal.empty")}</p>;
  const { points, grindUnit } = dialSeries(rows);
  return (
    <div className="space-y-2 px-4 pb-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        {t("journal.title")} · {t("journal.brews", { n: rows.length })}
      </div>
      {points.length > 1 && (
        <Suspense fallback={<div className="h-[200px]" />}>
          <DialInChart points={points} grindUnit={grindUnit} />
        </Suspense>
      )}
      <p className="text-[11px] leading-relaxed text-muted">{t("journal.chartHelp")}</p>
      <ul className="space-y-1">
        {rows.map((e) => (
          <li key={e.at} className="text-[12px] leading-relaxed text-label">
            {t("journal.row", {
              date: new Date(e.at).toLocaleDateString(locale === "es" ? "es" : "en"),
              method: METHOD_NAME[e.method] ?? e.method,
              dose: e.doseG,
              water: e.waterG,
              grind: e.settingLabel ?? grindLabel(e.grind, t),
            })}
            {e.taste ? ` · ${t(`taste.balance.${e.taste.balance}` as MessageKey)}` : ""}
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
          <div className="truncate text-[15px] font-medium text-white">{coffee.name || t("brew.thisBag")}</div>
          <div className="truncate text-[12px] text-muted">{sub}</div>
        </button>
        {active ? (
          <span className="rounded-lg bg-blue px-3 py-1.5 text-[12px] font-semibold text-white">{t("coffees.inUse")}</span>
        ) : (
          <button type="button" className={`${btn} text-blue`} onClick={onPick}>
            {t("coffees.use")}
          </button>
        )}
      </div>
      {open && (
        <>
          <div className="flex flex-wrap gap-2 px-4 pb-3">
            <button type="button" className={`${btn} text-blue`} onClick={onEdit}>
              {t("coffees.edit")}
            </button>
            <button type="button" className={`${btn} text-label`} onClick={onArchive}>
              {coffee.archived ? t("coffees.unarchive") : t("coffees.archive")}
            </button>
            <button type="button" className={`${btn} text-red`} onClick={onDelete}>
              {t("coffees.delete")}
            </button>
          </div>
          <Detail coffee={coffee} journal={journal} />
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
  onEdit,
  onArchive,
  onDelete,
}: {
  coffees: Coffee[];
  activeId?: string;
  journal: JournalEntry[];
  onPick: (c: Coffee) => void;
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
      onEdit={() => onEdit(c)}
      onArchive={() => onArchive(c)}
      onDelete={() => onDelete(c)}
    />
  );
  return (
    <div>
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
      <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{t("coffees.help")}</p>
    </div>
  );
}
