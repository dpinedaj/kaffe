import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useCollapseOnScroll } from "./shared/hooks/useCollapseOnScroll";
import BrewPage from "./brew/pages/BrewPage";
import { LiveSessionProvider, useLiveSession, type LivePreset } from "./roast/lib/live/LiveSessionProvider";
import type { CoachRequest } from "./shared/components/CoachHost";
import type { CoachAttachment, CoachMessage } from "./shared/lib/ai/chatStore";
import type { BrewAttach, BrewMethod } from "./brew/lib/brewCatalogue";
import { defaultIntent, type RoastIntent } from "./shared/lib/roastIntent";
import { PALETTE, trackFromLog, trackFromProfile, type OverlayTrack } from "./roast/lib/overlay";
import { LocaleSwitch, LocaleToggle, useI18n } from "./i18n/LocaleContext";
import { InstallButton } from "./shared/components/InstallButton";
import { BeanGlyph, CupGlyph, Welcome } from "./shared/components/Welcome";
import { AppMenu } from "./shared/components/AppMenu";
import { RoasterSelect } from "./shared/components/RoasterSelect";
import { parseKpro } from "./shared/lib/kpro";
import { useModeSwitch } from "./roast/hooks/useModeSwitch";
import { coachScreen, migrateRoastRoute, type RoastRoute } from "./roast/lib/roastRoute";
import { clearMode, loadMode, loadRoaster, saveMode, saveRoaster, type AppMode } from "./shared/lib/appMode";
import { roasterById, type RoasterId } from "./shared/lib/roasters";
import { onOpenScience, type ScienceTarget } from "./shared/lib/science";
import { cloneFromCard, upsertMine, type UserBrewRecipe } from "./brew/lib/brewRecipes";
import { CoachFab } from "./shared/components/CoachFab";
import { useCoachFabSuppressed } from "./shared/hooks/coachFabGate";
import { applyBrewCheck, type BrewCheck } from "./brew/lib/ai/checkProposal";
import { readBrewScreen } from "./brew/lib/ai/brewContext";
import { asReceived, decodeRecipe, sharedCodeFromHash } from "./brew/lib/shareRecipe";
import { SharedRecipeDialog } from "./brew/components/SharedRecipeDialog";
import {
  intentFromSaved,
  loadLibrary,
  removeProfile,
  savedFromGenerated,
  mergeResave,
  saveLibrary,
  type SavedProfile,
  upsertProfile,
  withRoastRecord,
} from "./shared/lib/storage";
import { KOFI_URL } from "./shared/lib/sponsor";
import { SaveFollowUp } from "./roast/components/SaveFollowUp";
import { bagFromSaved } from "./roast/lib/roastBag";
import { addCoffeeFromRoast, loadCoffees, saveCoffees } from "./brew/lib/coffees";
import type { RoastToBag } from "./shared/lib/roastToBag";
import { deductBatch, intentFromLot, loadLots, saveLots, type GreenLot } from "./roast/lib/green";

const RoastWorkspace = lazy(() => import("./roast/RoastWorkspace"));
const loadLibraryPage = () => import("./roast/components/LibraryPanel");
const LibraryPanel = lazy(loadLibraryPage);
/** Warm the lazy roast chunks so switching modes never shows a loading state. */
function preloadRoastChunks() {
  void loadLibraryPage();
}
const CoachRoot = lazy(() => import("./CoachRoot"));
const SciencePage = lazy(() => import("./shared/pages/SciencePage").then((m) => ({ default: m.SciencePage })));

type StudioTab = "parameters" | "flavor" | "zones" | "result" | "curve";
export type BrewSource = "coffees" | "bag" | "profile";

export default function App() {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<AppMode | null>(() => loadMode());
  const [roasterId, setRoasterId] = useState(() => loadRoaster());
  const [roastRoute, setRoastRoute] = useState<RoastRoute>("plan");
  const goRoute = useModeSwitch(roastRoute, setRoastRoute);
  /** The mode under the Library layer (the Library is not a mode of its own). */
  const lastRoastMode = useRef<RoastRoute>("plan");
  if (roastRoute !== "library") lastRoastMode.current = roastRoute;
  const [studioTab, setStudioTab] = useState<StudioTab>("parameters");
  const [intent, setIntent] = useState<RoastIntent>(defaultIntent);
  const [library, setLibrary] = useState<SavedProfile[]>([]);
  const [savedId, setSavedId] = useState<string | undefined>();
  const [lots, setLots] = useState<GreenLot[]>(loadLots);
  /** Green lot the roast being designed in Studio comes from (set by Library, "Generate"). */
  const [lotId, setLotId] = useState<string | undefined>();
  const [livePreset, setLivePreset] = useState<LivePreset | null>(null);
  /** The coach panel: open, with the chat an "Ask the coach" button asked for (none: the corner button). */
  const [coach, setCoach] = useState<{ key: number; request: CoachRequest | null } | null>(null);
  const fabSuppressed = useCoachFabSuppressed();
  const [liveSnapshot, setLiveSnapshot] = useState<CoachAttachment | null>(null);
  const [overlayTracks, setOverlayTracks] = useState<OverlayTrack[]>([]);
  const [overlayEditId, setOverlayEditId] = useState<string | null>(null);
  const [overlaySyncLevels, setOverlaySyncLevels] = useState(false);
  const [brewAttach, setBrewAttach] = useState<BrewAttach>({ kind: "generate" });
  const [brewSource, setBrewSource] = useState<BrewSource>("bag");
  const [science, setScience] = useState<ScienceTarget | null>(null);
  const closeScience = useCallback(() => setScience(null), []);
  /** A recipe link that opened the app: `recipe: null` means the link was broken. */
  const [incoming, setIncoming] = useState<{ recipe: UserBrewRecipe | null } | null>(null);
  const [coffeesVersion, setCoffeesVersion] = useState(0);
  const [followUp, setFollowUp] = useState<{ item: SavedProfile; lotId: string } | null>(null);
  const [openMine, setOpenMine] = useState<{ id: string; method: BrewMethod } | undefined>();

  useEffect(() => {
    function readHash() {
      const code = sharedCodeFromHash(window.location.hash);
      if (!code) return;
      // Drop the recipe from the address bar so a reload or a re-share does not ask again.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      void decodeRecipe(code, locale).then((recipe) => setIncoming({ recipe }));
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => onOpenScience(setScience), []);
  const collapsed = useCollapseOnScroll();
  const headerRef = useRef<HTMLElement>(null);
  const [headerH, setHeaderH] = useState(120);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;

  /**
   * On phones the header is fixed and a spacer keeps its full (expanded) height, so
   * collapsing it never shifts the page under your finger.
   */
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      if (!collapsedRef.current) setHeaderH(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);


  useEffect(() => {
    setLibrary(loadLibrary());
  }, []);

  function go(next: AppMode, roastAt?: RoastRoute) {
    setMode(next);
    saveMode(next);
    if (roastAt) setRoastRoute(migrateRoastRoute(roastAt));
    window.scrollTo({ top: 0 });
  }

  function pickRoaster(id: RoasterId) {
    setRoasterId(id);
    saveRoaster(id);
  }

  /** Brew what you roasted: jump to Brew with that roast on the Profile tab. */
  function brewRoast(attach: BrewAttach) {
    setBrewAttach(attach);
    setBrewSource("profile");
    go("brew");
  }

  /** Open the coach panel with a new chat seeded with a snapshot (and, from Live, the thread so far). Stays on the same screen. */
  function askCoach(attachments: CoachAttachment[], messages?: CoachMessage[]) {
    setCoach({ key: Date.now(), request: { key: String(Date.now()) + Math.random(), attachments, messages } });
  }

  /** The recipe goes through the same path as a shared link: saved under My recipes, then opened on Brew. */
  function openRecipeInBrew(recipe: UserBrewRecipe) {
    upsertMine(recipe);
    setOpenMine({ id: recipe.id, method: recipe.method });
    go("brew");
  }

  /** A "kaffe-check" change becomes a copy of the recipe on screen with that one field changed. */
  function applyCheckToNextBrew(check: BrewCheck) {
    const snap = readBrewScreen();
    if (!snap) return;
    const base = cloneFromCard(snap.recipe, t("coach.check.nextName", { name: snap.coffee?.name ?? snap.recipe.technique ?? snap.recipe.method }));
    const next = applyBrewCheck(base, check);
    if (next) openRecipeInBrew(next);
  }

  function addShared(recipe: UserBrewRecipe) {
    const saved = asReceived(recipe);
    upsertMine(saved);
    setIncoming(null);
    setOpenMine({ id: saved.id, method: saved.method });
    go("brew");
  }

  const roast = mode === "roast";
  // Mount Overlay only once visited, then keep it hidden-mounted so its state survives tab switches.
  // Live keeps listening while you look at another tab: mount once, then hide instead of unmounting.
  const roaster = roasterById(roasterId);
  const sharedDialog = incoming && (
    <SharedRecipeDialog recipe={incoming.recipe} onAdd={addShared} onClose={() => setIncoming(null)} />
  );

  if (mode == null) {
    return (
      <>
        <Welcome
          onDone={(next, rid) => {
            if (rid) pickRoaster(rid);
            go(next, "plan");
          }}
        />
        {sharedDialog}
      </>
    );
  }

  /** Roast to My coffees (Brew), idempotent by roast id. Brew reloads its list (no re-mount, so a running brew is kept). */
  function onAddToCoffees(r: RoastToBag) {
    const { items } = addCoffeeFromRoast(r);
    saveCoffees(items);
    setCoffeesVersion((v) => v + 1);
  }
  const isInCoffees = (roastId: string) => loadCoffees().some((c) => c.fromRoast === roastId);
  function openCoffees() {
    setBrewSource("coffees");
    go("brew");
  }

  async function saveCurrent() {
    const { generateProfile } = await import("./roast/lib/generate");
    const generated = generateProfile(intent);
    const prior = library.find((p) => p.id === savedId);
    // Re-saving a roast replaces its curve only: notes, roast date, favorite, colours, lot and live records stay.
    const item = mergeResave(
      savedFromGenerated(generated.kproText, intent, generated.curveName, generated.profile, savedId),
      prior,
    );
    const lot = lotId ? lots.find((l) => l.id === lotId) : undefined;
    if (lot && prior?.batchG === undefined) {
      item.lotId = lot.id;
      // Offered in the app (grams, then My coffees) once the roast is saved.
      setFollowUp({ item, lotId: lot.id });
    }
    setLibrary(upsertProfile(item));
    setSavedId(item.id);
    setLotId(undefined);
    setRoastRoute("library");
  }

  return (
    <LiveSessionProvider
      library={library}
      preset={livePreset}
      onOpenReview={() => goRoute("review")}
      onCompare={(plan, log) => {
        setOverlayTracks([
          ...(plan ? [trackFromProfile("live-plan", plan, PALETTE[0])] : []),
          trackFromLog("live-log", log, PALETTE[plan ? 1 : 0]),
        ]);
        setRoastRoute("review");
        window.scrollTo({ top: 0 });
      }}
      onRecordRoast={(id, rec) => {
        const item = library.find((p) => p.id === id);
        if (item) setLibrary(upsertProfile(withRoastRecord(item, rec)));
      }}
      onAlert={() => go("roast", "roast")}
      visible={roast && (roastRoute === "roast" || (roastRoute === "library" && lastRoastMode.current === "roast"))}
      onShow={() => go("roast", "roast")}
      onSnapshot={setLiveSnapshot}
      onContinueInCoach={askCoach}
    >
    <div className="flex min-h-dvh flex-col bg-ink">
      <header
        ref={headerRef}
        data-collapsed={collapsed || undefined}
        className="fixed inset-x-0 top-0 z-20 w-full border-b border-line bg-ink md:sticky md:bg-ink/90 md:backdrop-blur"
      >
        <div
          className={`flex items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] motion-safe:transition-[padding] motion-safe:duration-150 md:pb-3 ${
            collapsed ? "pb-2" : "pb-3"
          }`}
        >
          <div className={`flex min-w-0 items-center gap-2 md:flex-1 ${collapsed ? "" : "flex-1"}`}>
            <img src="./icons/icon.svg" alt="" className="h-8 w-8 shrink-0 rounded-xl" />
            <div className={`min-w-0 md:block ${collapsed ? "hidden" : ""}`}>
              <div className="text-[17px] font-semibold leading-none">Kaffe</div>
              <div className="truncate text-[11px] text-muted">
                <span className="hidden sm:inline">{t("brand.tagline")} · </span>v{__APP_VERSION__}
              </div>
            </div>
          </div>
          <div className="hidden md:block">
            <SectionSwitch mode={mode} onChange={(m) => go(m)} />
          </div>
          {collapsed && (
            <div className="flex min-w-0 flex-1 justify-center md:hidden">
              <SectionSwitch mode={mode} onChange={(m) => go(m)} />
            </div>
          )}
          <div className={`flex items-center justify-end gap-2 md:flex-1 ${collapsed ? "" : "flex-1"}`}>
            {import.meta.env.DEV && (
              <span className="hidden rounded-lg bg-card2 px-2 py-1 text-[11px] text-orange lg:inline">Local AI</span>
            )}
            <a
              href={KOFI_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("sponsor.aria")}
              title={t("sponsor.aria")}
              className="relative flex shrink-0 items-center gap-1 rounded-lg border border-line px-2 py-1 text-[12px] after:absolute after:-inset-2 after:content-[''] font-medium text-white hover:bg-card2"
            >
              <span className="text-[#ea4aaa]" aria-hidden="true">♥</span>
              <span className="hidden sm:inline">{t("sponsor.short")}</span>
            </a>
            <div className={`md:block ${collapsed ? "hidden" : ""}`}>
              <InstallButton />
            </div>
            {collapsed ? (
              <>
                <div className="md:hidden">
                  <LocaleToggle />
                </div>
                <div className="hidden md:block">
                  <LocaleSwitch />
                </div>
              </>
            ) : (
              <LocaleSwitch />
            )}
            <AppMenu roaster={roasterId} onRoaster={pickRoaster} onWelcome={() => {
              clearMode();
              setMode(null);
            }} />
          </div>
        </div>
        {!collapsed && (
          <div className="px-4 pb-3 md:hidden">
            <SectionSwitch mode={mode} onChange={(m) => go(m)} full />
          </div>
        )}
        {roast && (
          <div className="hidden items-center justify-between gap-3 border-t border-line/60 px-4 py-2 md:flex">
            <span />
            <label className="flex items-center gap-2 text-[13px] text-muted">
              {t("roaster.label")}
              <span className="flex items-center gap-1 rounded-lg bg-card px-2.5 py-1.5">
                <RoasterSelect value={roasterId} onChange={pickRoaster} />
                <span className="text-[11px]" aria-hidden="true">▾</span>
              </span>
            </label>
          </div>
        )}
      </header>
      <div aria-hidden="true" className="shrink-0 md:hidden" style={{ height: headerH }} />

      {/* Both sections keep a bar fixed to the bottom on phones: Roast's tabs, Brew's Start. */}
      <main className="flex min-h-0 flex-1 flex-col pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
        <Suspense fallback={null}>
        {roast && (
          <RoastWorkspace
            route={roastRoute}
            go={goRoute}
            coffees={{ has: isInCoffees, add: onAddToCoffees, open: openCoffees }}
            onPreload={preloadRoastChunks}
          plan={{
            intent,
            setIntent: (next) => {
              setIntent(next);
              setSavedId(undefined);
            },
            tab: studioTab,
            setTab: setStudioTab,
            onSave: saveCurrent,
            onBrew: () => brewRoast({ kind: "generate" }),
            onRoastNow: async () => {
              const { generateProfile } = await import("./roast/lib/generate");
              const g = generateProfile(intent);
              setLivePreset({ key: String(Date.now()), name: g.curveName, kproText: g.kproText });
              setRoastRoute("roast");
            },
            onAskCoach: (a) => askCoach([a]),
            roaster,
            roasterSelect: <RoasterSelect value={roasterId} onChange={pickRoaster} className="max-w-[220px] text-right" />,
          }}
          review={{
            library,
            tracks: overlayTracks,
            setTracks: setOverlayTracks,
            editId: overlayEditId,
            setEditId: setOverlayEditId,
            syncLevels: overlaySyncLevels,
            setSyncLevels: setOverlaySyncLevels,
            onSaveToLibrary: (item) => setLibrary(upsertProfile(item)),
            onOpenInGenerate: (next, existingId) => {
              setIntent(next);
              setSavedId(existingId);
              setRoastRoute("plan");
              setStudioTab("parameters");
            },
            studioIntent: intent,
            onAskCoach: (a) => askCoach([a]),
          }}
            renderLibrary={({ mode: libMode, busy, onPreview }) => {
              const openFromLibrary = (item: SavedProfile, openMode: "edit" | "base") => {
                setLotId(undefined);
                setIntent(intentFromSaved(item));
                setSavedId(openMode === "edit" ? item.id : undefined);
                setStudioTab("parameters");
                setRoastRoute("plan");
              };
              const compareFromLibrary = (item: SavedProfile) => {
                try {
                  const id = `lib-${item.id}`;
                  const profile = parseKpro(item.kproText, `${item.name}.kpro`);
                  setOverlayTracks((prev) =>
                    prev.some((x) => x.id === id)
                      ? prev
                      : [...prev, trackFromProfile(id, { ...profile, name: item.curveName }, PALETTE[prev.length % PALETTE.length])],
                  );
                  setOverlayEditId(id);
                  setRoastRoute("review");
                } catch {
                  /* an unreadable saved profile stays in the Library */
                }
              };
              return (
              <Suspense fallback={null}>
                <LibraryPanel
                  mode={libMode}
                  isInCoffees={isInCoffees}
                  onAddToCoffees={(item) => onAddToCoffees(bagFromSaved(item))}
                  onOpenCoffees={openCoffees}
                  onPreview={onPreview}
                  roastBusy={busy}
            items={library}
            lots={lots}
            onLotsChange={(next) => {
              setLots(next);
              saveLots(next);
            }}
            onGenerateLot={(lot) => {
              setIntent(intentFromLot(lot, intent));
              setSavedId(undefined);
              setLotId(lot.id);
              setRoastRoute("plan");
              setStudioTab("parameters");
              window.scrollTo({ top: 0 });
            }}
            onLibraryChange={(next) => {
              saveLibrary(next);
              setLibrary(next);
            }}
            onOpen={openFromLibrary}
            onCompare={compareFromLibrary}
            onToggleFavorite={(id) => {
              const next = library.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p));
              saveLibrary(next);
              setLibrary(next);
            }}
            onPatch={(id, partial) => {
              const next = library.map((p) => (p.id === id ? { ...p, ...partial } : p));
              saveLibrary(next);
              setLibrary(next);
            }}
            onRename={(id, name) => {
              const next = library.map((p) => (p.id === id ? { ...p, curveName: name, name: name.replace(/\s+/g, "_").slice(0, 17) } : p));
              saveLibrary(next);
              setLibrary(next);
            }}
            onDelete={(id) => setLibrary(removeProfile(id))}
            onBrew={(item) => brewRoast({ kind: "library", id: item.id })}
            onRoastNow={(item) => {
              setLivePreset({ key: item.id + Date.now(), name: item.curveName || item.name, kproText: item.kproText, libraryId: item.id });
              setRoastRoute("roast");
              window.scrollTo({ top: 0 });
            }}
                />
              </Suspense>
              );
            }}
          />
        )}
        <div className={roast ? "hidden" : undefined}>
          <BrewPage
            coffeesVersion={coffeesVersion}
            attach={brewAttach}
            setAttach={setBrewAttach}
            source={brewSource}
            setSource={setBrewSource}
            studioIntent={intent}
            library={library}
            openMine={openMine}
          />
        </div>
        </Suspense>
      </main>
      {sharedDialog}
      {followUp && (
        <SaveFollowUp
          lotName={lots.find((l) => l.id === followUp.lotId)?.name ?? ""}
          canDeduct={lots.find((l) => l.id === followUp.lotId)?.leftG !== undefined}
          onDeduct={(g) => {
            const next = deductBatch(lots, followUp.lotId, g);
            setLots(next);
            saveLots(next);
            setLibrary(upsertProfile({ ...followUp.item, batchG: g }));
          }}
          onAddCoffee={() => onAddToCoffees(bagFromSaved(followUp.item))}
          onClose={() => setFollowUp(null)}
        />
      )}

      {!coach && !fabSuppressed && <CoachFab onOpen={() => setCoach({ key: Date.now(), request: null })} />}
      {coach && (
        <Suspense fallback={null}>
          <CoachRoot
            key={coach.key}
            mode={mode}
            screen={coachScreen(roastRoute)}
            request={coach.request}
            studioIntent={intent}
            overlayTracks={overlayTracks}
            library={library}
            liveAttachment={liveSnapshot}
            onClose={() => setCoach(null)}
            onOpenRecipe={(recipe) => {
              setCoach(null);
              openRecipeInBrew(recipe);
            }}
            onApplyCheck={(check) => {
              setCoach(null);
              applyCheckToNextBrew(check);
            }}
            onOpenInGenerate={(next) => {
              setCoach(null);
              go("roast", "plan");
              setIntent(next);
              setSavedId(undefined);
              setStudioTab("parameters");
            }}
          />
        </Suspense>
      )}

      {roast && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink/95 px-2 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md justify-around">
            <TabIcon label={t("nav.plan")} active={roastRoute === "plan"} onClick={() => goRoute("plan")}>
              <path d="M4 7h16M4 12h16M4 17h16M8 4.5v5M15 9.5v5M10 14.5v5" />
            </TabIcon>
            <TabIcon label={t("nav.roastMode")} active={roastRoute === "roast"} onClick={() => goRoute("roast")} badge={<LiveBadge hide={roastRoute === "roast"} />}>
              <circle cx="12" cy="12" r="8" />
              <path d="M12 7.5V12l3 2" />
            </TabIcon>
            <TabIcon label={t("nav.review")} active={roastRoute === "review"} onClick={() => goRoute("review")}>
              <rect x="3.5" y="7.5" width="11" height="11" rx="1.5" />
              <rect x="9.5" y="3.5" width="11" height="11" rx="1.5" />
            </TabIcon>
            <TabIcon label={t("nav.library")} active={roastRoute === "library"} onClick={() => goRoute("library")}>
              <rect x="6" y="4" width="12" height="16" rx="1.5" />
              <path d="M9 9h6M9 13h6" />
            </TabIcon>
          </div>
        </nav>
      )}
      {science && (
        <Suspense fallback={null}>
          <SciencePage topic={science.topic ?? (mode === "roast" ? "roast" : "brew")} section={science.section} onClose={closeScience} />
        </Suspense>
      )}
    </div>
    </LiveSessionProvider>
  );
}

function SectionSwitch({ mode, onChange, full = false }: { mode: AppMode; onChange: (m: AppMode) => void; full?: boolean }) {
  const { t } = useI18n();
  const items: [AppMode, string, ReactNode][] = [
    ["brew", t("mode.brew"), <CupGlyph key="c" />],
    ["roast", t("mode.roast"), <BeanGlyph key="b" />],
  ];
  return (
    <div
      className={`rounded-xl bg-card p-1 ${full ? "grid w-full grid-cols-2" : "flex min-w-0 max-w-full md:shrink-0"}`}
      role="tablist"
      aria-label={t("mode.label")}
    >
      {items.map(([id, label, glyph]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          title={label}
          onClick={() => mode !== id && onChange(id)}
          className={`relative flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-semibold after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${
            full ? "px-3 py-2 text-[14px]" : "px-2 py-1.5 text-[13px] min-[360px]:px-2.5"
          } ${mode === id ? "bg-card2 text-white" : "text-muted"}`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`hidden h-4 w-4 shrink-0 min-[360px]:block ${mode === id ? "text-blue" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {glyph}
          </svg>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

/** A red dot on the Roast tab while a roast is running and another mode is in front. */
function LiveBadge({ hide }: { hide: boolean }) {
  const { t } = useI18n();
  const live = useLiveSession();
  if (!live.running || hide) return null;
  return (
    <span
      data-testid="roast-pill"
      role="img"
      aria-label={t("live.pillLabel")}
      className="absolute top-0.5 right-1.5 h-2.5 w-2.5 animate-pulse rounded-full bg-red"
    />
  );
}

function TabIcon({
  label,
  active,
  onClick,
  badge,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex min-h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 px-2 text-[11px] font-semibold whitespace-nowrap ${
        active ? "text-blue" : "text-muted"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
      {label}
      {badge}
    </button>
  );
}
