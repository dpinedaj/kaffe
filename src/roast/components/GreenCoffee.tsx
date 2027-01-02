import { useState } from "react";
import { Short } from "../../shared/components/Short";
import { Button, Card } from "../../shared/components/ui";
import { useI18n } from "../../i18n/LocaleContext";
import { ORIGINS, PROCESSES, VARIETIES, originById, type ProcessId } from "../../shared/lib/knowledge";
import { applyEdits } from "../../shared/lib/applyEdits";
import { seeOtherTabs } from "../../shared/hooks/useOtherTabs";
import { roastDateFor } from "../../shared/lib/storage";
import { loadLots, lotDensityClass, upsertLot, type GreenLot } from "../lib/green";
import type { MessageKey } from "../../i18n/en";

const INPUT = "rounded-md bg-card2 px-2 py-1 text-[12px] text-fg outline-none placeholder:text-muted";

function blankLot(): GreenLot {
  const o = ORIGINS[0];
  return {
    id: crypto.randomUUID(),
    name: "",
    originId: o.id,
    varietyId: o.suggestedVarietyId ?? VARIETIES[0].id,
    process: o.typicalProcess,
    altitudeM: o.typicalAltitude,
    purchasedOn: roastDateFor(0),
  };
}

const numOrUndef = (v: string): number | undefined => (v === "" || !Number.isFinite(Number(v)) || Number(v) < 0 ? undefined : Number(v));

/** Green-coffee inventory: lots, weight left, moisture / density readings; one tap to Generate. */
export function GreenCoffee({
  lots,
  onChange,
  onGenerate,
}: {
  lots: GreenLot[];
  onChange: (next: GreenLot[]) => void;
  onGenerate: (lot: GreenLot) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<GreenLot | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  /** The saved lot as it was when the draft was opened; none for a new one. */
  const [editing, setEditing] = useState<GreenLot>();

  function set<K extends keyof GreenLot>(key: K, value: GreenLot[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  function field(key: "altitudeM" | "boughtG" | "leftG" | "moisture" | "densityGL", label: MessageKey) {
    return (
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t(label)}</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={draft?.[key] ?? ""}
          onChange={(e) => set(key, numOrUndef(e.target.value))}
          className={INPUT}
        />
      </label>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-semibold">{t("green.title")}</h3>
          <div className="text-[12px] text-muted">
            <Short text={t("green.blurb")} />
          </div>
        </div>
        {!draft && (
          <Button variant="secondary" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => {
              setEditing(undefined);
              setDraft(blankLot());
            }}>
            {t("green.add")}
          </Button>
        )}
      </div>

      {lots.length === 0 && !draft && <p className="mt-3 text-[13px] text-muted">{t("green.empty")}</p>}

      <div className="mt-3 space-y-2">
        {lots.map((lot) => (
          <div key={lot.id} className="rounded-xl bg-card2/40 p-3 text-[13px]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{lot.name}</div>
                <div className="text-[12px] text-muted">
                  {[
                    originById(lot.originId).name,
                    lot.process,
                    lot.altitudeM ? `${lot.altitudeM} m` : "",
                    lot.moisture !== undefined ? `${lot.moisture}%` : "",
                    lot.densityGL ? `${lot.densityGL} g/L${lotDensityClass(lot) ? ` (${t(`green.density.${lotDensityClass(lot)}` as MessageKey)})` : ""}` : "",
                    lot.supplier ?? "",
                    lot.purchasedOn ?? "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                {lot.boughtG !== undefined && (
                  <div className="text-[12px] text-label">
                    {t("green.left", { left: lot.leftG ?? 0, bought: lot.boughtG })}
                  </div>
                )}
                {lot.note && <div className="text-[12px] text-label">{lot.note}</div>}
              </div>
              {confirmDel === lot.id ? (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("common.delete")}>
                  <span className="min-w-0 flex-1 text-[13px] text-label">{t("green.deleteConfirm", { name: lot.name })}</span>
                  <Button variant="secondary" size="sm" className="text-red!" onClick={() => onChange(lots.filter((l) => l.id !== lot.id))}>
                    {t("common.delete")}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirmDel(null)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => onGenerate(lot)}>
                    {t("green.generate")}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => {
                    setEditing(lot);
                    setDraft(lot);
                  }}>
                    {t("common.edit")}
                  </Button>
                  <Button variant="secondary" size="sm" className="text-red!" onClick={() => setConfirmDel(lot.id)}>
                    {t("common.delete")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {draft && (
        <div className="mt-3 space-y-2 rounded-xl bg-card2/40 p-3 text-[12px]">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-muted">{t("green.name")}</span>
              <input type="text" value={draft.name} onChange={(e) => set("name", e.target.value)} className={INPUT} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">{t("studio.origin")}</span>
              <select
                value={draft.originId}
                onChange={(e) => {
                  const o = originById(e.target.value);
                  setDraft({ ...draft, originId: o.id, process: o.typicalProcess, altitudeM: o.typicalAltitude, varietyId: o.suggestedVarietyId ?? draft.varietyId });
                }}
                className={INPUT}
              >
                {ORIGINS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">{t("studio.variety")}</span>
              <select value={draft.varietyId} onChange={(e) => set("varietyId", e.target.value)} className={INPUT}>
                {VARIETIES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">{t("studio.process")}</span>
              <select value={draft.process} onChange={(e) => set("process", e.target.value as ProcessId)} className={INPUT}>
                {PROCESSES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {field("altitudeM", "studio.altitude")}
            <label className="flex flex-col gap-1">
              <span className="text-muted">{t("green.purchasedOn")}</span>
              <input type="date" value={draft.purchasedOn ?? ""} onChange={(e) => set("purchasedOn", e.target.value || undefined)} className={INPUT} />
            </label>
            {field("boughtG", "green.boughtG")}
            {field("leftG", "green.leftG")}
            {field("moisture", "green.moisture")}
            {field("densityGL", "green.densityGL")}
            <label className="flex flex-col gap-1">
              <span className="text-muted">{t("green.supplier")}</span>
              <input type="text" value={draft.supplier ?? ""} onChange={(e) => set("supplier", e.target.value || undefined)} className={INPUT} />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-muted">{t("green.note")}</span>
              <input type="text" value={draft.note ?? ""} onChange={(e) => set("note", e.target.value || undefined)} className={INPUT} />
            </label>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!draft.name.trim()}
              onClick={async () => {
                const stored = loadLots().find((l) => l.id === draft.id);
                const edited = editing && stored ? applyEdits(editing, draft, stored) : draft;
                // A new lot with a purchase weight starts with all of it left.
                const lot = edited.boughtG !== undefined && edited.leftG === undefined ? { ...edited, leftG: edited.boughtG } : edited;
                const saved = { ...lot, name: lot.name.trim() };
                if (editing && !stored) {
                  // Deleted in another tab while it was open here: it comes back only as a new lot, and only if asked.
                  if (!window.confirm(t("tabs.deletedElsewhere"))) return;
                  // The other tab may have saved while the question was on screen.
                  await seeOtherTabs();
                  onChange(upsertLot(loadLots(), { ...saved, id: crypto.randomUUID() }));
                } else onChange(upsertLot(loadLots(), saved));
                setDraft(null);
              }}
            >
              {t("common.save")}
            </Button>
            <Button variant="secondary" size="sm" className="text-muted!" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
