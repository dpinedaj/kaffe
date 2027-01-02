import { useOtherTabs } from "../../shared/hooks/useOtherTabs";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Card, Segmented } from "../../shared/components/ui";
import { ColorLog } from "./ColorLog";
import { CuppingPanel } from "./CuppingPanel";
import { GreenCoffee } from "./GreenCoffee";
import { cuppingsCsv, loadCuppings, saveCuppings, type CuppingEntry } from "../lib/cupping";
import { loadLots, type GreenLot } from "../lib/green";
import { buildBundle, mergeById, parseBundle } from "../lib/libraryBundle";
import { colorCalibrationCsv, colorCalibrationRows } from "../../shared/lib/roastColor";
import { useI18n } from "../../i18n/LocaleContext";
import { downloadText } from "../lib/generate";
import { formatClock } from "../lib/curve";
import { daysSinceRoast, hasCurve, loadLibrary, type SavedProfile } from "../../shared/lib/storage";
import { tastesForLot } from "../../shared/lib/tasteLog";
import type { MessageKey } from "../../i18n/en";

type Mode = "plan" | "roast" | "review";
type Tab = "roasts" | "green";

/**
 * The Library as a picker inside the roast workspace layer: Roasts and Green lots tabs, search, compact rows with one
 * mode-aware primary action and a menu, and a drill-in (journal, colour, cupping, roast records) with a back arrow.
 */
export default function LibraryPanel({
  mode,
  items,
  lots,
  roastBusy = false,
  isInCoffees,
  onAddToCoffees,
  onOpenCoffees,
  onOpen,
  onCompare,
  onRoastNow,
  onBrew,
  onToggleFavorite,
  onRename,
  onPatch,
  onDelete,
  onLotsChange,
  onGenerateLot,
  onLibraryChange,
  onPreview,
}: {
  mode: Mode;
  items: SavedProfile[];
  lots: GreenLot[];
  /** A roast is running: "Roast this" is disabled so it cannot be replaced. */
  roastBusy?: boolean;
  isInCoffees: (roastId: string) => boolean;
  onAddToCoffees: (item: SavedProfile) => void;
  onOpenCoffees: () => void;
  onOpen: (item: SavedProfile, mode: "edit" | "base") => void;
  onCompare: (item: SavedProfile) => void;
  onRoastNow: (item: SavedProfile) => void;
  onBrew: (item: SavedProfile) => void;
  onToggleFavorite: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onPatch: (id: string, partial: Partial<Pick<SavedProfile, "roastedOn" | "notes" | "colors" | "measured">>) => void;
  onDelete: (id: string) => void;
  onLotsChange: (next: GreenLot[]) => void;
  onGenerateLot: (lot: GreenLot) => void;
  onLibraryChange: (next: SavedProfile[]) => void;
  /** Hover or focus on a row draws that profile as a ghost curve on the chart. */
  onPreview?: (item: SavedProfile | null) => void;
}) {
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<Tab>("roasts");
  const [query, setQuery] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  /** In-app rename and delete confirm (no browser prompt/confirm dialogs). */
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [headerMenu, setHeaderMenu] = useState(false);
  const [cuppings, setCuppings] = useState<CuppingEntry[]>(loadCuppings);
  useOtherTabs("kaffe.cupping.v1", () => setCuppings(loadCuppings()));
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .filter((x) => !q || `${x.curveName} ${x.name} ${x.notes ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  }, [items, query]);
  const detail = detailId ? items.find((x) => x.id === detailId) : undefined;

  function updateCuppings(next: CuppingEntry[]) {
    setCuppings(saveCuppings(next));
  }

  async function importFile(file: File) {
    try {
      const parsed = parseBundle(await file.text());
      // The lists as stored now: another tab may have saved while the file was being read.
      onLibraryChange(mergeById(loadLibrary(), parsed.library));
      onLotsChange(mergeById(loadLots(), parsed.green));
      updateCuppings(mergeById(loadCuppings(), parsed.cuppings));
      setNotice(t("library.imported", { n: parsed.library.length, g: parsed.green.length, c: parsed.cuppings.length }));
    } catch {
      setNotice(t("library.importFail"));
    }
  }

  const date = (item: SavedProfile) =>
    new Date(item.roastedOn ? `${item.roastedOn}T12:00:00` : item.createdAt).toLocaleDateString(locale === "es" ? "es" : "en");

  /** The row's one button. An entry with no curve has nothing to open, compare or roast. */
  const primary = (item: SavedProfile): { label: string; run: () => void; disabled?: boolean } | null =>
    !hasCurve(item)
      ? null
      : mode === "plan"
      ? { label: t("library.open"), run: () => onOpen(item, "edit") }
      : mode === "review"
        ? { label: t("library.addCompare"), run: () => onCompare(item) }
        : { label: t("library.roastNow"), run: () => onRoastNow(item), disabled: roastBusy };

  const menuItem = (key: string, label: ReactNode, run: () => void, disabled = false, danger = false) => (
    <Button key={key} type="button" variant="secondary" size="sm" disabled={disabled} className={danger ? "text-red" : ""} onClick={run}>
      {label}
    </Button>
  );

  function rowMenu(item: SavedProfile) {
    const inCoffees = isInCoffees(item.id);
    const curve = hasCurve(item);
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="library-row-menu">
        {curve && mode !== "plan" && menuItem("edit", t("library.editGenerate"), () => onOpen(item, "edit"))}
        {curve && mode !== "review" && menuItem("cmp", t("library.addCompare"), () => onCompare(item))}
        {curve && mode !== "roast" && menuItem("roast", t("library.roastNow"), () => onRoastNow(item), roastBusy)}
        {curve && menuItem("base", t("library.useBase"), () => onOpen(item, "base"))}
        {curve && menuItem("brew", t("library.brewRecipe"), () => onBrew(item))}
        {inCoffees ? (
          <span className="flex items-center gap-1 text-[13px] text-green">
            {t("coffees.inMine")} ·
            <Button type="button" variant="ghost" size="sm" onClick={onOpenCoffees}>
              {t("coffees.open")}
            </Button>
          </span>
        ) : (
          menuItem("coffee", t("library.addCoffee"), () => onAddToCoffees(item))
        )}
        {curve && menuItem("dl", t("common.download"), () => downloadText(`${item.name}.kpro`, item.kproText))}
        {renaming?.id === item.id ? (
          <form
            className="flex w-full items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = renaming.name.trim();
              if (name) onRename(item.id, name);
              setRenaming(null);
            }}
          >
            <input
              autoFocus
              aria-label={t("library.renamePrompt")}
              value={renaming.name}
              onChange={(e) => setRenaming({ id: item.id, name: e.target.value })}
              className="min-h-9 min-w-0 flex-1 rounded-lg bg-card2 px-3 text-[16px] text-fg outline-none ring-1 ring-line focus:ring-accent"
            />
            <Button type="submit" size="sm">
              {t("common.save")}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setRenaming(null)}>
              {t("common.cancel")}
            </Button>
          </form>
        ) : (
          menuItem("ren", t("common.rename"), () => {
            setConfirmDel(null);
            setRenaming({ id: item.id, name: item.curveName });
          })
        )}
        {confirmDel === item.id ? (
          <div className="flex w-full flex-wrap items-center gap-2" role="group" aria-label={t("common.delete")}>
            <span className="min-w-0 flex-1 text-[13px] text-label">{t("library.deleteConfirm", { name: item.curveName })}</span>
            <Button type="button" size="sm" variant="secondary" className="text-red" onClick={() => onDelete(item.id)}>
              {t("common.delete")}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmDel(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        ) : (
          menuItem(
            "del",
            t("common.delete"),
            () => {
              setRenaming(null);
              setConfirmDel(item.id);
            },
            false,
            true,
          )
        )}
        {roastBusy && <p className="w-full text-[12px] text-muted">{t("live.busy")}</p>}
      </div>
    );
  }

  if (tab === "roasts" && detail) {
    return (
      <div className="w-full space-y-3 px-1 pb-4" data-testid="library-detail">
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" aria-label={t("library.back")} onClick={() => setDetailId(null)}>
            ← {t("library.back")}
          </Button>
          <h3 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{detail.curveName}</h3>
        </div>
        <JournalRow item={detail} onPatch={(partial) => onPatch(detail.id, partial)} />
        <ColorLog item={detail} onPatch={(partial) => onPatch(detail.id, partial)} />
        <CuppingPanel roastId={detail.id} entries={cuppings} onChange={updateCuppings} />
        {(detail.roasts?.length ?? 0) > 0 && (
          <Card className="space-y-1 p-3 text-[13px]">
            <div className="font-semibold">{t("library.records")}</div>
            {[...(detail.roasts ?? [])].reverse().map((r) => (
              <div key={r.id} data-testid="roast-record" className="flex flex-wrap gap-x-3 text-muted">
                <span>{new Date(r.at).toLocaleString(locale === "es" ? "es" : "en")}</span>
                {r.fcS != null && <span>{t(r.logName && r.logFcS != null ? "library.markedFc" : "live.tl.fc")} {formatClock(r.fcS)}</span>}
                {r.ccS != null && <span>{t("live.tl.cc")} {formatClock(r.ccS)}</span>}
                {r.endS != null && <span>{t("live.tl.end")} {formatClock(r.endS)}</span>}
                {r.dtr != null && <span>{t("live.sumDtr")} {(r.dtr * 100).toFixed(1)}%</span>}
                {r.logName && (
                  <div className="flex w-full min-w-0 flex-wrap gap-x-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{t("library.logFile", { name: r.logName })}</span>
                    {r.logFcS != null && <span>{t("library.logFc")} {formatClock(r.logFcS)}</span>}
                  </div>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="w-full space-y-3 px-1 pb-4">
      <div className="flex items-center gap-2">
        <Segmented
          size="sm"
          className="flex-1"
          value={tab}
          options={[["roasts", t("library.tabRoasts")], ["green", t("library.tabGreen")]] as const}
          onChange={(id) => setTab(id)}
        />
        <Button type="button" variant="secondary" size="sm" aria-label={t("library.menu")} aria-expanded={headerMenu} onClick={() => setHeaderMenu((o) => !o)}>
          ⋯
        </Button>
      </div>
      {headerMenu && (
        <div className="flex flex-wrap gap-2" data-testid="library-header-menu">
          {(items.length > 0 || lots.length > 0 || cuppings.length > 0) &&
            menuItem("exp", t("library.exportJson"), () =>
              downloadText("kaffe-library.json", JSON.stringify(buildBundle(items, lots, cuppings), null, 2), "application/json"),
            )}
          {menuItem("imp", t("library.importJson"), () => fileRef.current?.click())}
          {colorCalibrationRows(items).length > 0 &&
            menuItem("col", t("color.exportCsv"), () => downloadText("kaffe-colour.csv", colorCalibrationCsv(items), "text/csv"))}
          {cuppings.length > 0 &&
            menuItem("cup", t("cupping.exportCsv"), () =>
              downloadText("kaffe-cuppings.csv", cuppingsCsv(cuppings, (id) => items.find((x) => x.id === id)?.curveName ?? ""), "text/csv"),
            )}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importFile(f);
          e.target.value = "";
        }}
      />
      {notice && <p className="text-[12px] text-muted">{notice}</p>}

      {tab === "green" ? (
        <GreenCoffee lots={lots} onChange={onLotsChange} onGenerate={onGenerateLot} />
      ) : (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("library.search")}
            aria-label={t("library.search")}
            className="min-h-11 w-full rounded-xl bg-card px-3 text-[14px] text-fg outline-none placeholder:text-muted"
          />
          {items.length === 0 ? (
            <Card className="p-6 text-center text-[14px] text-muted">{t("library.empty")}</Card>
          ) : shown.length === 0 ? (
            <Card className="p-6 text-center text-[14px] text-muted">{t("library.noMatch")}</Card>
          ) : (
            <div className="space-y-2">
              {shown.map((item) => {
                const p = primary(item);
                const days = daysSinceRoast(item.roastedOn);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-card p-3"
                    data-testid="library-row"
                    onPointerEnter={() => onPreview?.(item)}
                    onPointerLeave={() => onPreview?.(null)}
                    onFocus={() => onPreview?.(item)}
                    onBlur={() => onPreview?.(null)}
                  >
                    {/* Two lines: the full name has the width (up to two lines), the actions sit beside the date. */}
                    <div className="flex items-start gap-1">
                      <button
                        type="button"
                        className="min-w-0 flex-1 py-1 text-left"
                        aria-label={`${t("library.details")}: ${item.curveName}`}
                        onClick={() => {
                          onPreview?.(null);
                          setDetailId(item.id);
                        }}
                      >
                        <div className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{item.curveName}</div>
                      </button>
                      <button type="button" aria-label={t("library.favorite")} aria-pressed={!!item.favorite} onClick={() => onToggleFavorite(item.id)} className="-mt-1 min-h-11 min-w-9 shrink-0 text-[18px] text-orange">
                        {item.favorite ? "★" : "☆"}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1 truncate text-[12px] text-muted">
                        {date(item)}
                        {days != null ? ` · ${t("library.daysAgo", { days })}` : ""}
                        {item.roasts?.length ? ` · ${item.roasts.length === 1 ? t("rlog.countOne") : t("library.roastCount", { n: item.roasts.length })}` : ""}
                      </div>
                      {p && (
                        <Button type="button" size="sm" className="shrink-0" disabled={p.disabled} title={p.disabled ? t("live.busy") : undefined} onClick={p.run}>
                          {p.label}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="shrink-0"
                        aria-label={t("library.rowMenu")}
                        aria-expanded={menuFor === item.id}
                        onClick={() => setMenuFor(menuFor === item.id ? null : item.id)}
                      >
                        ⋯
                      </Button>
                    </div>
                    {menuFor === item.id && rowMenu(item)}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function JournalRow({
  item,
  onPatch,
}: {
  item: SavedProfile;
  onPatch: (partial: Pick<SavedProfile, "roastedOn" | "notes">) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // Only what was typed here is held; otherwise the box shows what is stored, which another tab may change.
  const [typed, setNotes] = useState<string | null>(null);
  const notes = typed ?? item.notes ?? "";
  const days = daysSinceRoast(item.roastedOn);
  const cups = tastesForLot(`library:${item.id}`);
  const last = cups[0];
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        <label className="flex items-center gap-2">
          <span>{t("library.roasted")}</span>
          <input
            type="date"
            value={item.roastedOn ?? ""}
            onChange={(e) => onPatch({ roastedOn: e.target.value || undefined })}
            className="rounded-md bg-card2 px-2 py-1 text-[12px] text-fg outline-none"
          />
        </label>
        {days != null && <span>{t("library.daysAgo", { days })}</span>}
        <button type="button" className="text-accent-ink" onClick={() => setOpen(!open)}>
          {item.notes ? t("library.notesEdit") : t("library.notesAdd")}
        </button>
      </div>
      {item.notes && !open && <p className="mt-1 text-[13px] leading-relaxed text-label">{item.notes}</p>}
      {last && (
        <p className="mt-1 text-[12px] text-muted">
          {t("library.lastCup", { n: cups.length })} · {t(`taste.balance.${last.balance}` as MessageKey)} ·{" "}
          {t(`taste.strength.${last.strength}` as MessageKey)}
          {last.stars ? ` · ${"★".repeat(last.stars)}` : ""}
          {last.note ? ` · ${last.note}` : ""}
        </p>
      )}
      {open && (
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => {
              if (typed === null) return;
              onPatch({ notes: typed.trim() || undefined });
              setNotes(null);
            }}
          rows={3}
          placeholder={t("library.notesPh")}
          className="mt-2 w-full rounded-xl bg-card2 px-3 py-2 text-[13px] text-fg outline-none placeholder:text-muted"
        />
      )}
    </div>
  );
}
