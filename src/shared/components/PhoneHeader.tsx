import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { AppMode } from "../lib/appMode";
import type { RoasterId } from "../lib/roasters";
import { KOFI_URL } from "../lib/sponsor";
import { AppMenu } from "./AppMenu";
import { Logo } from "./Logo";
import { BeanGlyph, CupGlyph } from "./Welcome";

const BTN = "obsidian flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-fg";

/**
 * The phone and tablet (below lg) top bar: logo, the title that is also the Brew / Roast switch ("Wednesday / Brew ⌄"),
 * the sponsor heart, "How Kaffe works" and the ⋯ menu (language, theme, install, update).
 */
export function PhoneHeader({
  headerRef,
  current,
  topLine,
  onPick,
  scienceOpen,
  onScience,
  badge,
  roaster,
  onRoaster,
  onWelcome,
}: {
  headerRef: RefObject<HTMLElement | null>;
  /** The screen in front: Science is a page of its own, not a mode. */
  current: AppMode | "science";
  /** Small line above the title: the weekday (or the roaster on Roast). Hidden on the narrowest phones. */
  topLine: string;
  onPick: (m: AppMode) => void;
  scienceOpen: boolean;
  /** Open Science, or leave it when it is open. */
  onScience: () => void;
  /** The live-roast dot while another screen is in front. */
  badge?: ReactNode;
  roaster: RoasterId;
  onRoaster: (id: RoasterId) => void;
  onWelcome: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const name = current === "science" ? t("nav.science") : t(current === "roast" ? "mode.roast" : "mode.brew");
  const items: [AppMode, string, ReactNode][] = [
    ["brew", t("mode.brew"), <CupGlyph key="c" />],
    ["roast", t("mode.roast"), <BeanGlyph key="b" />],
  ];
  return (
    <header
      ref={headerRef}
      data-testid="phone-header"
      className="fixed inset-x-0 top-0 z-20 w-full border-b border-line bg-ink md:sticky md:glass lg:hidden"
    >
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 min-[360px]:px-4">
        <Logo className="h-9 w-9 shrink-0 rounded-xl" />
        <div ref={box} className="relative min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={t("nav.sectionMenu")}
            onClick={() => setOpen((v) => !v)}
            className="relative flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] leading-tight font-semibold text-muted max-[359px]:hidden">{topLine}</span>
              <span className="block truncate text-[18px] leading-tight font-bold tracking-tight">{name}</span>
            </span>
            <svg viewBox="0 0 16 16" className={`h-4 w-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m4 6 4 4 4-4" />
            </svg>
            {badge}
          </button>
          {open && (
            <div role="menu" aria-label={t("nav.sectionMenu")} className="absolute top-full left-0 z-50 mt-1 w-48 rounded-2xl bg-card p-1.5 text-left shadow-2xl ring-1 ring-line">
              {items.map(([id, label, glyph]) => {
                const on = current === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={on}
                    aria-current={on ? "page" : undefined}
                    onClick={() => {
                      setOpen(false);
                      onPick(id);
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold ${on ? "bg-accent-soft text-accent-ink" : "text-fg hover:bg-card2"}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {glyph}
                    </svg>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {on && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("sponsor.aria")}
          title={t("sponsor.aria")}
          className={`${BTN} text-[18px]`}
        >
          <span className="text-[var(--heart)]" aria-hidden="true">♥</span>
        </a>
        <button
          type="button"
          aria-label={t("science.title")}
          title={t("science.title")}
          aria-pressed={scienceOpen}
          onClick={onScience}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ${scienceOpen ? "bg-accent text-on-accent" : "obsidian text-fg"}`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />
          </svg>
        </button>
        <AppMenu kitchen={current === "brew"} roaster={roaster} onRoaster={onRoaster} onWelcome={onWelcome} />
      </div>
    </header>
  );
}
