import { useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { Card } from "../../shared/components/ui";
import { originLabel, varietyLabel } from "../../i18n/labels";
import { originById, varietyById, type FlavorId } from "../../shared/lib/knowledge";
import type { JournalEntry } from "../lib/journal";
import { DialInDetail } from "./DialInJournal";
import { daysSinceRoast } from "../../shared/lib/storage";
import type { Coffee } from "../lib/coffees";
import { Short } from "../../shared/components/Short";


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
          <DialInDetail coffee={coffee} journal={journal} onApply={onApply} onGoals={onGoals} />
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
