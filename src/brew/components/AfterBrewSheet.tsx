import { useRef, useState, type ComponentProps } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { Sheet } from "../../shared/components/Sheet";
import { Button, Card, Row } from "../../shared/components/ui";
import { saveAfterTab, type AfterTab } from "../lib/afterBrew";
import type { JournalExtract } from "../lib/journal";
import { RoastDateField } from "./RoastDateField";
import ExtractCard from "./ExtractCard";
import { TasteCard } from "./TasteCard";

type TasteProps = Omit<ComponentProps<typeof TasteCard>, "embedded" | "onDraft" | "ref">;

/**
 * After a brew: rate the cup by taste, with a refractometer, or both, then save once. Both land on the same journal
 * entry (the page does the journaling in `onTasteSaved` / `onExtract`).
 */
export function AfterBrewSheet({
  initialTab,
  taste,
  extractRecipe,
  noBrew,
  saveCoffee,
  canDismiss,
  onExtract,
  onSaved,
  onDismiss,
  onClose,
}: {
  initialTab: AfterTab;
  taste: TasteProps;
  extractRecipe: ComponentProps<typeof ExtractCard>["recipe"];
  /** No brew entry to attach a reading to: it is kept in the readings history only. */
  noBrew: boolean;
  /** A bag in use that is not a saved coffee: Name and Roasted, so Save also keeps the coffee and the cup lands in its journal. */
  saveCoffee?: {
    name: string;
    onName: (v: string) => void;
    placeholder: string;
    days: number;
    onDays: (d: number) => void;
    /** Saves the coffee and returns its lot and label for the cup. */
    save: () => { lot: string; lotLabel: string };
  };
  /** There is a brew waiting to be rated: offer "Not now". */
  canDismiss: boolean;
  /** A reading was saved; the page adds it to the brew's journal entry. */
  onExtract: (extract: JournalExtract) => void;
  /** Something was saved (the Rate prompt is done). */
  onSaved: () => void;
  onDismiss: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<AfterTab>(initialTab);
  const [tasteReady, setTasteReady] = useState(false);
  const [extractReady, setExtractReady] = useState(false);
  const tasteDraft = useRef<{ ready: boolean; commit: (as?: { lot: string; lotLabel?: string }) => void } | null>(null);
  const extractDraft = useRef<{ ready: boolean; commit: () => JournalExtract | undefined } | null>(null);

  function pickTab(next: AfterTab) {
    setTab(next);
    saveAfterTab(next);
  }

  return (
    <Sheet onClose={onClose} labelledBy="after-brew-title" className="max-h-[90vh] max-w-lg bg-card">
      {(close) => (
        <>
          <div data-sheet-drag className="px-5 pt-3 pb-2">
            <h3 id="after-brew-title" className="text-[18px] font-semibold text-white">
              {t("extract.title")}
            </h3>
          </div>
          <div className="px-4 pb-2">
            <div role="tablist" aria-label={t("extract.title")} className="flex rounded-lg bg-card2 p-0.5">
              {(
                [
                  ["taste", t("after.taste")],
                  ["extract", t("after.extract")],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`after-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`after-panel-${id}`}
                  onClick={() => pickTab(id)}
                  className={`min-h-9 flex-1 rounded-md px-3 text-[13px] font-semibold ${tab === id ? "bg-blue text-white" : "text-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
            <div role="tabpanel" id="after-panel-taste" aria-labelledby="after-tab-taste" hidden={tab !== "taste"}>
              <TasteCard
                {...taste}
                embedded
                onDraft={(d) => {
                  tasteDraft.current = d;
                  setTasteReady(d.ready);
                }}
              />
            </div>
            <div role="tabpanel" id="after-panel-extract" aria-labelledby="after-tab-extract" hidden={tab !== "extract"}>
              <ExtractCard
                recipe={extractRecipe}
                embedded
                onDraft={(d) => {
                  extractDraft.current = d;
                  setExtractReady(d.ready);
                }}
              />
              {noBrew && !saveCoffee && extractReady && <p className="mt-2 px-1 text-[12px] text-muted">{t("after.noBrew")}</p>}
            </div>
          </div>
          {saveCoffee && (
            <div className="px-4 pt-1" data-testid="after-save-coffee">
              <div className="px-1 pb-1 text-[12px] font-semibold text-muted">{t("after.saveCoffee")}</div>
              <Card>
                <Row label={t("brew.days")} inline>
                  <RoastDateField days={saveCoffee.days} onChange={saveCoffee.onDays} />
                </Row>
                <Row label={t("coffees.name")} last inline>
                  <input
                    value={saveCoffee.name}
                    onChange={(e) => saveCoffee.onName(e.target.value)}
                    placeholder={saveCoffee.placeholder}
                    aria-label={t("coffees.name")}
                    enterKeyHint="done"
                    className="w-full min-w-0 bg-transparent text-right text-[15px] text-white outline-none placeholder:text-label"
                  />
                </Row>
              </Card>
            </div>
          )}
          <div className="flex gap-2 px-4 pt-2 pb-4">
            {canDismiss && (
              <Button
                variant="secondary"
                onClick={() => {
                  onDismiss();
                  close();
                }}
              >
                {t("after.notNow")}
              </Button>
            )}
            <Button
              className="flex-1"
              disabled={!tasteReady && !extractReady}
              onClick={() => {
                // Taste first (it finds or makes the brew's entry), then the reading joins that same entry.
                const as = saveCoffee?.save();
                if (tasteDraft.current?.ready) tasteDraft.current.commit(as);
                if (extractDraft.current?.ready) {
                  const x = extractDraft.current.commit();
                  if (x) onExtract(x);
                }
                onSaved();
                close();
              }}
            >
              {t("after.save")}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
