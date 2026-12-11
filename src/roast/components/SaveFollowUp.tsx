import { useState } from "react";
import { Sheet } from "../../shared/components/Sheet";
import { Button } from "../../shared/components/ui";
import { useI18n } from "../../i18n/LocaleContext";

/**
 * After a Plan save from a green lot: how many grams of green the roast used (taken off the lot), then whether to add
 * the roast to My coffees. Replaces the browser prompt. Either step can be skipped.
 */
export function SaveFollowUp({
  lotName,
  canDeduct,
  onDeduct,
  onAddCoffee,
  onClose,
}: {
  lotName: string;
  /** The lot tracks a weight left, so a deduction makes sense. */
  canDeduct: boolean;
  onDeduct: (grams: number) => void;
  onAddCoffee: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [step, setStep] = useState<"deduct" | "coffee">(canDeduct ? "deduct" : "coffee");
  const [grams, setGrams] = useState("100");
  return (
    <Sheet onClose={onClose} label={step === "deduct" ? t("library.deductTitle") : t("library.addCoffeeAsk")}>
      {(close) => (
        <div className="space-y-4 p-5" data-testid="save-followup">
          {step === "deduct" ? (
            <>
              <h2 className="text-[17px] font-semibold">{t("library.deductTitle")}</h2>
              <p className="text-[13px] text-muted">{t("library.deductBody", { name: lotName })}</p>
              <label className="block text-[13px] text-muted">
                {t("library.grams")}
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-lg bg-card2 px-3 text-[16px] text-white outline-none"
                />
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setStep("coffee")}>
                  {t("library.skip")}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const g = Number(grams);
                    if (g > 0) onDeduct(g);
                    setStep("coffee");
                  }}
                >
                  {t("library.deduct")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[17px] font-semibold">{t("library.addCoffeeAsk")}</h2>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={close}>
                  {t("library.notNow")}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    onAddCoffee();
                    close();
                  }}
                >
                  {t("library.addCoffee")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
