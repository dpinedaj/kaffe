import { useI18n } from "../../i18n/LocaleContext";

/**
 * The floating coach button, bottom right on every Brew and Roast screen. On phones it sits above the
 * bottom bars (Brew's Start bar, Roast's tabs). The shell decides when it shows (not while the brew timer
 * or a live roast is running, nor while the coach is open) and loads the coach only when it is tapped.
 */
export function CoachFab({ onOpen }: { onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      aria-label={t("coach.fabLabel")}
      title={t("coach.fabLabel")}
      onClick={onOpen}
      className="fixed right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-blue text-white shadow-lg ring-1 ring-black/20 bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-6 md:right-6"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-7l-4.5 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z" />
      </svg>
    </button>
  );
}
