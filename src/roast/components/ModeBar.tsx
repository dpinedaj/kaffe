import type { ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { RoastRoute } from "../lib/roastRoute";

const MODES = ["plan", "roast", "review", "library"] as const;

/** Plan | Live | Review | Library segmented control (the pill slides). Banner (lg): translucent track on the dark hero. */
export function ModeBar({
  route,
  onChange,
  onPreload,
  pill,
  pillLabel,
  banner = false,
}: {
  route: RoastRoute;
  onChange: (r: RoastRoute) => void;
  /** Called on pointer enter / focus so the next mode's code is ready before the click. */
  onPreload?: () => void;
  /** A roast is running while another mode is open: "● 5:12" on the Roast tab, which returns to it. */
  pill?: ReactNode;
  pillLabel?: string;
  /** Desktop banner: translucent track on the dark hero, selected = white pill. */
  banner?: boolean;
}) {
  const { t } = useI18n();
  const labels = { plan: t("nav.plan"), roast: t("nav.roastMode"), review: t("nav.review"), library: t("nav.library") };
  const index = MODES.indexOf(route as (typeof MODES)[number]);
  return (
    <div className="flex items-center gap-2" data-testid="mode-bar" onPointerEnter={onPreload} onFocus={onPreload}>
      {/* Equal tabs (the banner track sizes to its widest word), so the pill's quarter steps land on each tab. */}
      <div role="tablist" className={`relative p-1 ${banner ? "grid grid-cols-4 rounded-full bg-white/12" : "obsidian flex flex-1 rounded-2xl"}`}>
        {index >= 0 && (
          <span
            aria-hidden="true"
            className={`absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] ${banner ? "rounded-full bg-white" : "rounded-xl bg-hero"} transition-transform duration-200 ease-out motion-reduce:transition-none`}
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
            className={`relative z-10 flex-1 font-semibold transition-colors duration-200 motion-reduce:transition-none ${banner ? "rounded-full px-4 py-2 text-[13px]" : "min-h-11 min-w-0 rounded-xl px-1 text-[13px] min-[360px]:text-[14px]"} ${route === id ? (banner ? "text-hero" : "text-on-hero") : banner ? "text-on-hero/85" : "text-muted"}`}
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
    </div>
  );
}
