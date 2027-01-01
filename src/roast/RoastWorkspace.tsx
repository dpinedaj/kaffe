import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useI18n } from "../i18n/LocaleContext";
import { useIsLg, useMediaQuery } from "../shared/hooks/useMediaQuery";
import { originById, varietyById } from "../shared/lib/knowledge";
import { parseKpro, type Point } from "../shared/lib/kpro";
import type { SavedProfile } from "../shared/lib/storage";
import { ChartStage } from "./components/ChartStage";
import { shortOrigin } from "./lib/studioSummary";
import { ModeBar } from "./components/ModeBar";
import { useLiveSession } from "./lib/live/LiveSessionProvider";
import { RoastPillText, useRoastMode, type CoffeesBridge } from "./modes/RoastMode";
import { expandCurve } from "./lib/curve";
import type { RoastRoute } from "./lib/roastRoute";
import { usePlanMode } from "./modes/PlanMode";
import { useReviewMode } from "./modes/ReviewMode";

type PlanProps = Omit<Parameters<typeof usePlanMode>[0], "active" | "stageRef" | "ghost" | "pinMini" | "onOpenLibrary">;
type ReviewProps = Omit<Parameters<typeof useReviewMode>[0], "ghost" | "onOpenLibrary">;
type Mode = "plan" | "roast" | "review";

/**
 * The one roast screen: a persistent frame (left panel, chart stage) whose content changes with the mode. Modes that
 * have been visited stay mounted (hidden and inert), so state, charts and scroll survive a switch. The Library is a
 * layer over the left panel (a sheet on phones), never a page.
 */
export default function RoastWorkspace({
  route,
  go,
  coffees,
  plan,
  review,
  renderLibrary,
  onPreload,
  roasterSelect,
}: {
  route: RoastRoute;
  /** Switch route (from useModeSwitch: scroll memory, view transition). */
  go: (r: RoastRoute) => void;
  /** My coffees bridge (App owns the storage): is this roast in, add it, open the list. */
  coffees: CoffeesBridge;
  plan: PlanProps;
  review: ReviewProps;
  /** The Library content; `onPreview` draws a profile as a ghost curve on the chart. */
  renderLibrary: (api: { mode: Mode; busy: boolean; onPreview: (item: SavedProfile | null) => void; close: () => void }) => ReactNode;
  /** Warm the lazy chunks (Live, Library): called after first paint and when the switch is touched. */
  onPreload: () => void;
  /** Roaster picker, shown in the desktop banner (App removes its header row on wide screens). */
  roasterSelect?: ReactNode;
}) {
  const { t } = useI18n();
  const lg = useIsLg();
  // lg+ and at least 720 px tall: the Plan and Live pages fit the window and their long cards scroll inside themselves.
  const tall = useMediaQuery("(min-height: 720px)");
  const libraryOpen = route === "library";
  const [lastMode, setLastMode] = useState<Mode>("plan");
  useEffect(() => {
    if (route !== "library") setLastMode(route);
  }, [route]);
  const mode: Mode = libraryOpen ? lastMode : route;
  const stageMode = mode;
  // The card desk (Plan, Live): six cards beside the chart. Review keeps the left panel.
  const desk = lg && mode !== "review";
  const fit = desk && tall;

  const seen = useRef(new Set<string>());
  seen.current.add(mode);
  if (libraryOpen) seen.current.add("library");

  const stageRef = useRef<HTMLDivElement>(null);
  // Review's sticky chart and Library sit under the banner, whose height wraps with the window: measure it.
  // A callback ref: the banner remounts when Review wraps it in its sticky strip.
  const [bannerH, setBannerH] = useState(120);
  const bannerObs = useRef<ResizeObserver | null>(null);
  const bannerRef = useCallback((el: HTMLDivElement | null) => {
    bannerObs.current?.disconnect();
    bannerObs.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBannerH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    bannerObs.current = ro;
  }, []);
  const [ghostItem, setGhostItem] = useState<SavedProfile | null>(null);
  const ghost = useMemo<Point[] | null>(() => {
    if (!ghostItem) return null;
    try {
      return expandCurve(parseKpro(ghostItem.kproText, `${ghostItem.name}.kpro`).roast);
    } catch {
      return null;
    }
  }, [ghostItem]);
  useEffect(() => {
    if (!libraryOpen) setGhostItem(null);
  }, [libraryOpen]);

  const live = useLiveSession();
  // While a roast runs, "Roast this now" returns to it instead of replacing the session.
  const planSlots = usePlanMode({ ...plan, onOpenLibrary: () => go("library"), onRoastNow: live.running ? async () => go("roast") : plan.onRoastNow, active: stageMode === "plan", stageRef, ghost, pinMini: libraryOpen && !lg });
  const reviewSlots = useReviewMode({ ...review, ghost, onOpenLibrary: () => go("library") });
  // Test hook: counts workspace renders on the stage node (the clock tick must not re-render the workspace).
  useEffect(() => {
    const el = stageRef.current;
    if (el) el.dataset.renders = String(Number(el.dataset.renders ?? 0) + 1);
  });
  const roastSlots = useRoastMode({ stageRef, active: mode === "roast", coffees });
  const slots = stageMode === "review" ? reviewSlots : stageMode === "roast" ? roastSlots : planSlots;

  useEffect(() => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    if (idle) idle(onPreload);
    else window.setTimeout(onPreload, 400);
  }, [onPreload]);

  useEffect(() => {
    if (!libraryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") go(lastMode);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [libraryOpen, go, lastMode]);

  const modeBar = <ModeBar pill={live.running && mode !== "roast" ? <RoastPillText /> : undefined} pillLabel={t("live.pillLabel")} route={libraryOpen ? "library" : mode} onChange={(r) => go(r === "library" && libraryOpen ? lastMode : r)} onPreload={onPreload} />;

  const bannerModeBar = <ModeBar banner pill={live.running && mode !== "roast" ? <RoastPillText /> : undefined} pillLabel={t("live.pillLabel")} route={libraryOpen ? "library" : mode} onChange={(r) => go(r === "library" && libraryOpen ? lastMode : r)} onPreload={onPreload} />;

  const keep = (id: Mode, on: boolean, node: ReactNode, display: string) =>
    seen.current.has(id) ? (
      <div key={id} data-mode={id} className={on ? display : "hidden"} inert={!on} aria-hidden={!on}>
        {node}
      </div>
    ) : null;

  const panelDisplay = fit ? "block h-full min-h-0" : "block";
  const panelStack = (
    <>
      {keep("plan", mode === "plan", planSlots.panel, panelDisplay)}
      {keep("review", mode === "review", reviewSlots.panel, "block")}
      {keep("roast", mode === "roast", roastSlots.panel, panelDisplay)}
    </>
  );
  const chartDisplay = "flex min-h-0 flex-1 flex-col";
  const chartStack = (
    <>
      {keep("plan", stageMode === "plan", planSlots.chart, chartDisplay)}
      {keep("review", stageMode === "review", reviewSlots.chart, chartDisplay)}
      {keep("roast", stageMode === "roast", roastSlots.chart, chartDisplay)}
    </>
  );
  const closeLibrary = () => go(lastMode);
  const library = seen.current.has("library") ? (
    <LibraryLayer open={libraryOpen} lg={lg} desk={desk} title={t("nav.library")} onClose={closeLibrary}>
      {renderLibrary({ mode, busy: live.running, onPreview: setGhostItem, close: closeLibrary })}
    </LibraryLayer>
  ) : null;

  const stage = (
    <ChartStage
      fit={lg}
      desk={desk}
      deskFit={fit}
      lead={lg ? undefined : modeBar}
      stageRef={stageRef}
      tiles={slots.tiles}
      whole={slots.wholeTiles}
      strip={slots.strip}
      note={slots.note}
      footer={lg && !desk ? <div className="h-9 shrink-0">{slots.footer}</div> : undefined}
    >
      {chartStack}
    </ChartStage>
  );

  if (lg) {
    const { intent, roaster } = plan;
    const origin = originById(intent.originId);
    const variety = varietyById(intent.varietyId);
    const modeName = mode === "plan" ? t("nav.plan") : mode === "roast" ? t("nav.roastMode") : t("nav.review");
    const style = intent.roastStyle === "light" || intent.roastStyle === "medium" || intent.roastStyle === "dark" ? t(`style.${intent.roastStyle}`) : "";
    const oName = origin?.name ? shortOrigin(origin.name) : undefined;
    const title = [oName && variety?.name ? `${oName} ${variety.name}` : oName ?? variety?.name, style].filter(Boolean).join(" · ") || modeName;
    const sub = [t(`process.${intent.process}` as "process.washed"), intent.altitudeM ? `${intent.altitudeM} m` : "", intent.densityGL ? `${Math.round(intent.densityGL)} g/L` : ""].filter(Boolean).join(" · ");
    const roastNow = live.running ? async () => go("roast") : plan.onRoastNow;
    const eyebrow = [modeName, roaster ? `${roaster.brand} ${roaster.model}` : ""].filter(Boolean).join(" · ");
    const picker = roasterSelect && <div className="[&_option]:bg-card [&_option]:text-fg [&_select]:text-on-hero!">{roasterSelect}</div>;
    // One banner in every mode (Review included), so a switch never changes its shape.
    const bannerBody = (
      <div
        ref={bannerRef}
        data-testid="roast-banner"
        className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl bg-hero px-7 py-4 text-on-hero"
      >
        <div className="min-w-0 flex-[1_1_480px]">
          <div className="truncate text-[13px] font-semibold tracking-[0.04em] text-hero-muted uppercase">{eyebrow}</div>
          <div className="mt-1 flex min-w-0 items-center gap-3">
            <h1 className="min-w-0 truncate text-[30px] leading-tight font-bold tracking-tight">{title}</h1>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => go(libraryOpen ? lastMode : "library")}
              className="flex h-8 shrink-0 items-center rounded-full border border-white/25 px-3 text-[14px] font-semibold text-hero-muted"
            >
              {plan.library.length === 1 ? t("rlog.countOne") : t("plan.roastsPill", { n: plan.library.length })}
              <span aria-hidden="true" className="ml-1">▾</span>
            </button>
          </div>
          <p className="mt-1 truncate text-[15px] text-hero-muted" data-testid="roast-summary">
            {slots.summary ?? sub}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {bannerModeBar}
          {picker}
          {/* A fixed slot (the longest label, "Mark first crack", fits): the switch stays put whatever the mode's button is. */}
          <div className="flex w-[13.5rem] shrink-0 justify-end">
            {mode === "plan" && (
              <button type="button" onClick={() => void roastNow()} className="flex items-center gap-2 rounded-full bg-warm px-6 py-3 text-[16px] font-bold whitespace-nowrap text-on-warm">
                {t("studio.roastNow")}
              </button>
            )}
            {mode === "roast" && roastSlots.bannerAction}
          </div>
        </div>
      </div>
    );
    const banner = desk ? (
      bannerBody
    ) : (
      // Review: the left panel scrolls the page, so the banner stays stuck on top.
      <div className="scene-fill sticky top-0 z-30 -mt-5 -mb-4 pt-5 pb-4">{bannerBody}</div>
    );
    return (
      <div
        style={{ "--roast-banner-h": `${bannerH}px` } as CSSProperties}
        className={`mx-auto flex w-full max-w-[1760px] min-w-0 flex-col gap-4 ${desk ? (fit ? "h-[calc(100dvh-2.5rem)] min-h-0" : "flex-1") : "flex-1"}`}>
        {banner}
        <div
          className={`grid min-h-0 gap-4 ${desk ? "grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" : "grid-cols-[420px_minmax(0,1fr)]"} ${fit ? "flex-1" : "flex-1"}`}
        >
          {/* overflow-x clip (not hidden: sticky still works): the closing Library slides out of its column, not over the rail. */}
          <div className={`relative min-w-0 overflow-x-clip ${desk ? (fit ? "min-h-0" : "") : "self-start"}`} style={{ viewTransitionName: "roast-panel" }}>
            {panelStack}
            {library}
          </div>
          {stage}
        </div>
      </div>
    );
  }
  return (
    <>
      <div className={`mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-3 p-4 ${mode === "plan" ? "pb-[5rem]" : ""}`}>
        {stage}
        <div style={{ viewTransitionName: "roast-panel" }}>{panelStack}</div>
      </div>
      {library}
      {planSlots.extras}
      {roastSlots.extras}
    </>
  );
}

/** Desktop: a layer over the left column only (slides in from its left edge). Phones: a panel under the pinned mini chart. */
function LibraryLayer({
  open,
  lg,
  desk,
  title,
  onClose,
  children,
}: {
  open: boolean;
  lg: boolean;
  /** Plan and Live on lg+: the layer covers the card grid (its whole column) instead of a 420 px panel. */
  desk: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const header = (
    <div className="scene-fill sticky top-0 z-10 flex items-center justify-between px-3 pt-1 pb-2">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <button type="button" aria-label={t("common.close")} onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full text-[20px] text-muted">
        ✕
      </button>
    </div>
  );
  if (lg) {
    return (
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${desk ? "h-full" : ""}`} data-testid="library-layer">
        <div
          inert={!open}
          aria-hidden={!open}
          // An opaque drawer from the left edge: no fade, so its text never shows through the panel beneath. Closed, it
          // is also hidden once the slide ends: on wide screens the off-column position still falls in the page margin.
          className={`${desk ? "h-full" : "sticky top-[calc(var(--roast-banner-h)+36px)] h-[calc(100dvh-var(--roast-banner-h)-56px)]"} overflow-y-auto overscroll-contain rounded-3xl bg-ink ring-1 ring-line transition-[transform,visibility] duration-[260ms] ease-[cubic-bezier(.32,.72,0,1)] motion-reduce:transition-none ${
            open ? "pointer-events-auto visible translate-x-0" : "invisible -translate-x-[calc(100%+3rem)]"
          }`}
        >
          {header}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div
      inert={!open}
      aria-hidden={!open}
      data-testid="library-sheet"
      // Phones: the whole screen above the bottom row (the Library tab or the ✕ closes it).
      // A short rise and fade (not a full-height slide across the bottom nav).
      className={`fixed inset-x-0 top-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 overflow-y-auto overscroll-contain bg-ink px-3 pt-[env(safe-area-inset-top)] pb-3 transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(.32,.72,0,1)] motion-reduce:transition-none ${
        open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      }`}
    >
      {header}
      {children}
    </div>
  );
}
