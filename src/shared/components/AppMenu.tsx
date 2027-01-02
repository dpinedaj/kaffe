import { useEffect, useRef, useState } from "react";
import { LocaleSwitch, useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { applyUpdate, iconNote, installHelp, promptInstall, pwaState, subscribePwa, type PwaState } from "../lib/pwa";
import type { RoasterId } from "../lib/roasters";
import { openScience } from "../lib/science";
import { openKitchenSetup } from "../lib/kitchen";
import { BackupDialog } from "./BackupDialog";
import { InstallGuide, isIosGuide } from "./InstallGuide";
import { RoasterSelect } from "./RoasterSelect";
import { Segmented, Toggle } from "./ui";
import { useTheme } from "../hooks/useTheme";
import { COLOUR_STYLES } from "../lib/theme";
import { useLearningMode } from "../hooks/useLearningMode";
import { useLuciHidden } from "../hooks/useLuciHidden";
import { KOFI_URL, REPO_URL, SPONSOR_URL } from "../lib/sponsor";


export function AppMenu({
  roaster,
  onRoaster,
  onWelcome,
  rail = false,
  kitchen = false,
}: {
  roaster: RoasterId;
  onRoaster: (id: RoasterId) => void;
  onWelcome: () => void;
  /** In the wide-screen side rail: a rail-sized trigger, and the menu opens beside the rail. */
  rail?: boolean;
  /** Brew is in front: show Kitchen setup (only the Brew page answers it). */
  kitchen?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pwa, setPwa] = useState<PwaState>(() => pwaState());
  const [howTo, setHowTo] = useState(false);
  const [guide, setGuide] = useState(false);
  const [backup, setBackup] = useState(false);
  const [learning, setLearning] = useLearningMode();
  const [luciHidden, setLuciHidden] = useLuciHidden();
  const { pref: themePref, setPref: setThemePref, style, setStyle } = useTheme();
  const help = installHelp();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => subscribePwa(setPwa), []);
  const canInstall = !pwa.installed && (!pwa.chromium || pwa.canPrompt);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      const el = e.target as Element;
      if (box.current && !box.current.contains(el)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t("menu.label")}
        className={
          rail
            ? "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-rail-icon hover:bg-white/10 hover:text-on-hero"
            : "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-card2 text-fg"
        }
      >
        {pwa.updateReady && (
          <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-ink" aria-hidden="true" />
        )}
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className={
            rail
              ? "popover fixed bottom-5 left-[104px] z-50 max-h-[calc(100dvh-2.5rem)] w-80 overflow-y-auto rounded-2xl bg-card p-2 text-left shadow-2xl ring-1 ring-line"
              : "popover fixed inset-x-4 top-[calc(env(safe-area-inset-top)+64px)] z-50 max-h-[calc(100dvh-5rem-env(safe-area-inset-top))] overflow-y-auto rounded-2xl bg-card p-2 text-left shadow-2xl ring-1 ring-line sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
          }
        >
          {pwa.updateReady && (
            <button
              type="button"
              role="menuitem"
              onClick={applyUpdate}
              className="mb-1 flex w-full items-center justify-between rounded-xl bg-accent px-3 py-2.5 text-left text-[14px] font-semibold text-on-accent"
            >
              {t("install.update")}
              <span aria-hidden="true">↻</span>
            </button>
          )}
          {!pwa.updateReady && canInstall && (
            <div className="mb-1">
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  if (pwa.canPrompt) {
                    setOpen(false);
                    await promptInstall();
                  } else if (isIosGuide(help)) {
                    setOpen(false);
                    setGuide(true);
                  } else setHowTo((v) => !v);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px] text-fg hover:bg-card2"
              >
                {t("install.title")}
                <span className="text-muted" aria-hidden="true">⬇</span>
              </button>
              {howTo && (
                <p className="px-3 pb-2 text-[12px] leading-relaxed text-muted">
                  {t(`install.${help}` as MessageKey)}
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              openScience();
            }}
            className="mb-1 flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
          >
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("science.title")}</span>
              <span className="block text-[12px] text-muted">{t("science.menuBody")}</span>
            </span>
            <span className="text-muted" aria-hidden="true">→</span>
          </button>
          <div className="rounded-xl px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("roaster.label")}</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <RoasterSelect value={roaster} onChange={onRoaster} className="min-w-0 flex-1 text-[15px]" />
              <span className="text-[12px] text-muted" aria-hidden="true">▾</span>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{t("roaster.help")}</p>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <span className="text-[14px] text-fg">{t("nav.lang")}</span>
            <LocaleSwitch />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <span className="text-[14px] text-fg">{t("theme.label")}</span>
            <Segmented
              size="sm"
              value={themePref}
              onChange={setThemePref}
              options={[
                ["system", t("theme.system")],
                ["light", t("theme.light")],
                ["dark", t("theme.dark")],
              ]}
            />
          </div>
          <div className="rounded-xl px-3 py-2.5">
            <span id="colours-label" className="block text-[14px] text-fg">{t("colours.label")}</span>
            <div role="group" aria-labelledby="colours-label" className="mt-2 grid grid-cols-3 gap-2">
              {COLOUR_STYLES.map((id) => (
                <button
                  key={id}
                  type="button"
                  data-colour={id}
                  aria-pressed={style === id}
                  onClick={() => setStyle(id)}
                  className="relative flex min-h-[72px] flex-col items-center gap-1.5 rounded-xl bg-card2 px-1 py-2 text-center text-[11.5px] leading-[14px] font-medium text-fg ring-1 ring-line ring-inset aria-pressed:font-bold aria-pressed:ring-2 aria-pressed:ring-fg"
                >
                  {/* Sample: the style's page, banner and accent (index.css). */}
                  <span aria-hidden="true" className="block h-[22px] w-12 rounded-full bg-[linear-gradient(90deg,var(--a)_0_34%,var(--b)_34%_67%,var(--c)_67%)] shadow-[0_0_0_1px_var(--color-line)]" />
                  <span>{t(`colours.${id}`)}</span>
                  {/* Chosen is not told by colour alone: a heavier frame, bold name and a tick. */}
                  {style === id && (
                    <span aria-hidden="true" className="absolute -top-1.5 -right-1 h-[18px] w-[18px] rounded-full bg-fg text-[12px] leading-[18px] font-bold text-card">✓</span>
                  )}
                </button>
              ))}
            </div>
            {pwa.installed && (
              <p data-testid="icon-note" className="mt-2 text-[12px] leading-relaxed text-muted">
                {t(`colours.note.${iconNote()}`)}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("learning.label")}</span>
              <span className="block text-[12px] text-muted">{t("learning.body")}</span>
            </span>
            <Toggle on={learning} onChange={setLearning} label={t("learning.label")} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("luci.show")}</span>
              <span className="block text-[12px] text-muted">{t("luci.showBody")}</span>
            </span>
            <Toggle on={!luciHidden} onChange={(on) => setLuciHidden(!on)} label={t("luci.show")} />
          </div>
          {kitchen && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                openKitchenSetup();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
            >
              <span className="min-w-0">
                <span className="block text-[14px] text-fg">{t("brew.kitchenSetup")}</span>
                <span className="block text-[12px] text-muted">{t("brew.kitchenSetupBody")}</span>
              </span>
              <span className="text-muted" aria-hidden="true">→</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onWelcome();
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px] text-fg hover:bg-card2"
          >
            {t("menu.welcome")}
            <span className="text-muted" aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setBackup(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
          >
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("backup.title")}</span>
              <span className="block text-[12px] text-muted">{t("backup.menuBody")}</span>
            </span>
            <span className="text-muted" aria-hidden="true">→</span>
          </button>
          <a
            role="menuitem"
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
          >
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("menu.kofi")}</span>
              <span className="block text-[12px] text-muted">{t("menu.kofiBody")}</span>
            </span>
            <span className="text-muted" aria-hidden="true">↗</span>
          </a>
          <a
            role="menuitem"
            href={SPONSOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
          >
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("menu.sponsor")}</span>
              <span className="block text-[12px] text-muted">{t("menu.sponsorBody")}</span>
            </span>
            <span className="text-muted" aria-hidden="true">↗</span>
          </a>
          <a
            role="menuitem"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card2"
          >
            <span className="min-w-0">
              <span className="block text-[14px] text-fg">{t("menu.source")}</span>
              <span className="block text-[12px] text-muted">{t("menu.sourceBody")}</span>
            </span>
            <span className="text-muted" aria-hidden="true">↗</span>
          </a>
          <div className="mt-1 border-t border-line px-3 pt-2.5 pb-1 text-[12px] text-muted">
            {t("menu.version", { v: __APP_VERSION__ })}
          </div>
        </div>
      )}
      {backup && <BackupDialog onClose={() => setBackup(false)} returnFocus={trigger} />}
      {guide && <InstallGuide kind={help} onClose={() => setGuide(false)} />}
    </div>
  );
}
