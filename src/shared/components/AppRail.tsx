import type { ReactNode } from "react";
import { LuciFigure } from "./luci/LuciFigure";
import { LOCALES } from "../../i18n/translate";
import { useI18n } from "../../i18n/LocaleContext";
import type { RoasterId } from "../lib/roasters";
import type { AppMode } from "../lib/appMode";
import { KOFI_URL } from "../lib/sponsor";
import { useTheme } from "../hooks/useTheme";
import { AppMenu } from "./AppMenu";
import { BeanGlyph, CupGlyph } from "./Welcome";

const BTN = "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl";
const IDLE = "text-rail-icon hover:bg-white/10 hover:text-on-hero";
const ON = "bg-accent text-on-accent";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/**
 * The wide-screen (lg+) side rail that replaces the top header: mode switch, Library (roast only), Coach, Science,
 * then theme, language and the menu at the bottom.
 */
export function AppRail({
  mode,
  onMode,
  libraryActive,
  onLibrary,
  onCoach,
  onScience,
  scienceActive,
  roastBadge,
  roaster,
  onRoaster,
  onWelcome,
}: {
  mode: AppMode;
  onMode: (m: AppMode) => void;
  libraryActive: boolean;
  onLibrary: () => void;
  onCoach: () => void;
  onScience: () => void;
  /** "How Kaffe works" is the page in front: its icon is selected and no mode is. */
  scienceActive: boolean;
  /** A badge over the Roast icon (a roast is running while another mode is in front). */
  roastBadge?: ReactNode;
  roaster: RoasterId;
  onRoaster: (id: RoasterId) => void;
  onWelcome: () => void;
}) {
  const { t, locale, setLocale } = useI18n();
  const { resolved, setPref } = useTheme();
  const nextLocale = LOCALES[(LOCALES.findIndex((l) => l.id === locale) + 1) % LOCALES.length];
  const themeName = t(resolved === "dark" ? "theme.dark" : "theme.light");
  const modes: [AppMode, string, ReactNode][] = [
    ["brew", t("mode.brew"), <CupGlyph key="c" />],
    ["roast", t("mode.roast"), <BeanGlyph key="b" />],
  ];
  return (
    <header
      data-testid="app-rail"
      // sticky makes the rail a stacking context: without a z-index the page cards paint over its open menu
      className="sticky top-5 z-30 hidden h-[calc(100dvh-2.5rem)] w-[76px] shrink-0 self-start rounded-[28px] bg-rail py-[18px] shadow-[0_0_0_1px_rgb(255_255_255/0.06)] lg:block"
    >
      <nav aria-label="Kaffe" className="flex h-full flex-col items-center gap-1.5">
        <img src="./icons/icon.svg?v=2" alt="" className="mb-3.5 h-11 w-11 shrink-0 rounded-2xl" />
        <div role="tablist" aria-label={t("mode.label")} className="flex flex-col items-center gap-1.5">
          {modes.map(([id, label, glyph]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id && !scienceActive}
              aria-label={label}
              title={label}
              onClick={() => (mode !== id || scienceActive) && onMode(id)}
              className={`${BTN} ${mode === id && !scienceActive ? ON : IDLE}`}
            >
              <Icon>{glyph}</Icon>
              {id === "roast" && roastBadge}
            </button>
          ))}
        </div>
        {mode === "roast" && (
          <button
            type="button"
            aria-label={t("nav.library")}
            title={t("nav.library")}
            aria-pressed={libraryActive && !scienceActive}
            onClick={onLibrary}
            className={`${BTN} ${libraryActive && !scienceActive ? ON : IDLE}`}
          >
            <Icon>
              <rect x="6" y="4" width="12" height="16" rx="1.5" />
              <path d="M9 9h6M9 13h6" />
            </Icon>
          </button>
        )}
        <div role="separator" className="my-1.5 h-px w-7 bg-white/15" />
        <button type="button" aria-label={t("coach.fabLabel")} title={t("coach.fabLabel")} onClick={onCoach} className={`${BTN} ${IDLE}`}>
          <LuciFigure pose="front" avatar className="h-8 w-8" />
        </button>
        <button type="button" aria-label={t("science.title")} title={t("science.title")} aria-current={scienceActive ? "page" : undefined} onClick={onScience} className={`${BTN} ${scienceActive ? ON : IDLE}`}>
          <Icon>
            <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />
          </Icon>
        </button>
        <div className="flex-1" />
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("sponsor.aria")}
          title={t("sponsor.aria")}
          className={`${BTN} ${IDLE} text-[18px]`}
        >
          <span className="text-[#ea4aaa]" aria-hidden="true">♥</span>
        </a>
        <button
          type="button"
          aria-label={t("theme.label")}
          title={`${t("theme.label")}: ${themeName}`}
          onClick={() => setPref(resolved === "dark" ? "light" : "dark")}
          className={`${BTN} ${IDLE}`}
        >
          <Icon>
            {resolved === "dark" ? (
              <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
            ) : (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5" />
              </>
            )}
          </Icon>
        </button>
        <button
          type="button"
          aria-label={`${t("nav.lang")}: ${nextLocale.label}`}
          title={`${t("nav.lang")}: ${nextLocale.label}`}
          onClick={() => setLocale(nextLocale.id)}
          className={`${BTN} ${IDLE} text-[13px] font-bold`}
        >
          {LOCALES.find((l) => l.id === locale)?.label ?? locale.toUpperCase()}
        </button>
        <AppMenu rail kitchen={mode === "brew" && !scienceActive} roaster={roaster} onRoaster={onRoaster} onWelcome={onWelcome} />
      </nav>
    </header>
  );
}
