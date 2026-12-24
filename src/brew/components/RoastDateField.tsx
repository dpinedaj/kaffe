import { useI18n } from "../../i18n/LocaleContext";
import { daysSinceRoast, roastDateFor } from "../../shared/lib/storage";

function CalendarIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <rect x="2" y="3" width="12" height="11" rx="2" />
      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
    </svg>
  );
}

/**
 * Roast day as a date chip (opens the native picker) next to a day stepper.
 * Both edit the same value: picking a date sets the days, stepping moves the date.
 */
export function RoastDateField({
  days,
  onChange,
  maxDays = 60,
  compact = false,
}: {
  days: number;
  onChange: (days: number) => void;
  maxDays?: number;
  /** One chip, "12 Dec · day 4", that opens the date picker (the dashboard's Coffee card). */
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const iso = roastDateFor(days);
  const [y, m, d] = iso.split("-").map(Number);
  const shown = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(new Date(y, m - 1, d));
  const set = (n: number) => onChange(Math.max(0, Math.min(maxDays, n)));
  const step = "flex h-8 w-8 items-center justify-center text-[18px] leading-none text-accent-ink disabled:text-muted";
  const chipText = compact ? t("brew.roastedDay", { date: shown, n: days }) : shown;
  const chip = (
      <label className={`date-chip relative flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-card2 px-2.5 text-[13px] ${compact ? "min-w-0 font-medium text-accent-ink" : "text-fg"}`}>
        <span className="shrink-0 text-accent-ink">
          <CalendarIcon />
        </span>
        <span className="truncate">{chipText}</span>
        <input
          type="date"
          value={iso}
          min={roastDateFor(maxDays)}
          max={roastDateFor(0)}
          aria-label={t("brew.roastDate")}
          // Remember a click or tap, so that focus gets no ring (index.css); the first key press brings it back.
          onPointerDown={(e) => (e.currentTarget.dataset.pointer = "")}
          onKeyDown={(e) => delete e.currentTarget.dataset.pointer}
          onBlur={(e) => delete e.currentTarget.dataset.pointer}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.();
            } catch {
              /* older browsers open it on tap anyway */
            }
          }}
          onChange={(e) => {
            const n = daysSinceRoast(e.target.value);
            if (n != null) set(n);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
  );
  if (compact) return chip;
  return (
    <div className="flex items-center justify-end gap-2">
      {chip}
      <div className="flex h-8 items-center rounded-lg bg-card2">
        <button type="button" className={step} aria-label={t("brew.dayLess")} disabled={days <= 0} onClick={() => set(days - 1)}>
          −
        </button>
        <span className="min-w-[3.25rem] text-center text-[13px] tabular-nums text-fg">
          {days === 0 ? t("brew.today") : t("library.daysAgo", { days })}
        </span>
        <button type="button" className={step} aria-label={t("brew.dayMore")} disabled={days >= maxDays} onClick={() => set(days + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
