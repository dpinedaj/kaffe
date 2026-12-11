import type { ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { RoastRoute } from "../lib/roastRoute";

const MODES = ["plan", "roast", "review"] as const;

/** Plan | Roast | Review segmented control (the pill slides) with the Library beside it. md and up only. */
export function ModeBar({
  route,
  onChange,
  onPreload,
  pill,
  pillLabel,
}: {
  route: RoastRoute;
  onChange: (r: RoastRoute) => void;
  /** Called on pointer enter / focus so the next mode's code is ready before the click. */
  onPreload?: () => void;
  /** A roast is running while another mode is open: "● 5:12" on the Roast tab, which returns to it. */
  pill?: ReactNode;
  pillLabel?: string;
}) {
  const { t } = useI18n();
  const labels = { plan: t("nav.plan"), roast: t("nav.roastMode"), review: t("nav.review") };
  const index = MODES.indexOf(route as (typeof MODES)[number]);
  return (
    <div className="hidden items-center gap-2 md:flex" data-testid="mode-bar" onPointerEnter={onPreload} onFocus={onPreload}>
      <div role="tablist" className="relative flex flex-1 rounded-xl bg-card p-1">
        {index >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card2 transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ transform: `translateX(${index * 100}%)` }}
          />
        )}
        {MODES.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={route === id}
            onClick={() => onChange(id)}
            className={`relative z-10 flex-1 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors duration-200 motion-reduce:transition-none ${route === id ? "text-white" : "text-muted"}`}
          >
            {labels[id]}
            {id === "roast" && pill && (
              <span data-testid="roast-pill" className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-red/20 px-2 py-0.5 text-[11px] text-red tabular-nums" aria-label={pillLabel}>
                {pill}
              </span>
            )}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={route === "library"}
        onClick={() => onChange("library")}
        className={`flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors duration-200 motion-reduce:transition-none ${route === "library" ? "bg-card2 text-white" : "bg-card text-muted"}`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="4" width="12" height="16" rx="1.5" />
          <path d="M9 9h6M9 13h6" />
        </svg>
        {t("nav.library")}
      </button>
    </div>
  );
}
