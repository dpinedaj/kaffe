import { useOtherTabs } from "./shared/hooks/useOtherTabs";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import BrewPage from "./brew/pages/BrewPage";
import { LiveSessionProvider, useLiveSession, type LivePreset } from "./roast/lib/live/LiveSessionProvider";
import type { CoachRequest } from "./shared/components/CoachHost";
import type { CoachAttachment, CoachMessage } from "./shared/lib/ai/chatStore";
import type { BrewAttach, BrewMethod } from "./brew/lib/brewCatalogue";
import { defaultIntent, type RoastIntent } from "./shared/lib/roastIntent";
import { PALETTE, trackFromLog, trackFromProfile, type OverlayTrack } from "./roast/lib/overlay";
import { useI18n } from "./i18n/LocaleContext";
import { Welcome } from "./shared/components/Welcome";
import { PhoneHeader } from "./shared/components/PhoneHeader";
import { AppRail } from "./shared/components/AppRail";
import { useTheme } from "./shared/hooks/useTheme";
import { RoasterSelect } from "./shared/components/RoasterSelect";
import { parseKpro } from "./shared/lib/kpro";
import { useModeSwitch } from "./roast/hooks/useModeSwitch";
import { coachScreen, migrateRoastRoute, type RoastRoute } from "./roast/lib/roastRoute";
import { clearMode, loadMode, loadRoaster, saveMode, saveRoaster, type AppMode } from "./shared/lib/appMode";
import { roasterById, type RoasterId } from "./shared/lib/roasters";
import { closeAllSheets } from "./shared/components/Sheet";
import { onOpenScience, type ScienceTarget } from "./shared/lib/science";
import { cloneFromCard, upsertMine, type UserBrewRecipe } from "./brew/lib/brewRecipes";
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
  storeRoastRecord,
  priorEntry,
  hasCurve,
} from "./shared/lib/storage";
import { SaveFollowUp } from "./roast/components/SaveFollowUp";
import { bagFromSaved } from "./roast/lib/roastBag";
import { addCoffeeFromRoast, loadCoffees, saveCoffees } from "./brew/lib/coffees";
import type { RoastToBag } from "./shared/lib/roastToBag";
import { deductBatch, intentFromLot, loadLots, saveLots, type GreenLot } from "./roast/lib/green";
import { LuciFigure } from "./shared/components/luci/LuciFigure";
import { LuciPet } from "./shared/components/luci/LuciPet";
import { useLuciHidden } from "./shared/hooks/useLuciHidden";
import { LUCI_E2E_KEY } from "./shared/lib/luci";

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
  useTheme();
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
  const [liveSnapshot, setLiveSnapshot] = useState<CoachAttachment | null>(null);
  const [overlayTracks, setOverlayTracks] = useState<OverlayTrack[]>([]);
  const [overlayEditId, setOverlayEditId] = useState<string | null>(null);
  const [overlaySyncLevels, setOverlaySyncLevels] = useState(false);
  const [brewAttach, setBrewAttach] = useState<BrewAttach>({ kind: "generate" });
  const [brewSource, setBrewSource] = useState<BrewSource>("bag");
  const [science, setScience] = useState<ScienceTarget | null>(null);
  const [luciHidden] = useLuciHidden();
  // Automated browsers (Playwright) keep the plain coach button unless a spec asks for Luci.
  const [luciOff] = useState(() => {
    try {
      return navigator.webdriver === true && localStorage.getItem(LUCI_E2E_KEY) !== "1";
    } catch {
      return false;
    }
  });
  const closeScience = useCallback(() => setScience(null), []);
  /** Science is a page with its own history entry: leaving it goes Back, which closes it. */
  const leaveScience = () => {
    if (science) window.history.back();
  };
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
  useEffect(() => {
    const unsub = onOpenScience((target) => {
      void closeAllSheets();
      setScience(target);
    });
    return unsub;
  }, []);
  const headerRef = useRef<HTMLElement>(null);
  const [headerH, setHeaderH] = useState(120);

  /** On phones the header is fixed and a spacer keeps its height, so the page starts right under it. */
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      setHeaderH(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);


  useEffect(() => {
    setLibrary(loadLibrary());
  }, []);
  // Another tab saved or merged: take its list. A plan or lot it deleted is no longer the one in use here.
  useOtherTabs("kaffe.library.v1", () => {
    const next = loadLibrary();
    setLibrary(next);
    if (savedId && !next.some((p) => p.id === savedId)) setSavedId(undefined);
  });
  useOtherTabs("kaffe.green.v1", () => {
    const next = loadLots();
    setLots(next);
    if (lotId && !next.some((l) => l.id === lotId)) setLotId(undefined);
  });

  function go(next: AppMode, roastAt?: RoastRoute) {
    leaveScience();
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
  const weekday = new Date().toLocaleDateString(locale === "es" ? "es" : "en", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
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
    // Read after the wait: another tab may have saved the plan or the lot meanwhile.
    const prior = priorEntry(loadLibrary(), savedId, generated.kproText);
    // Re-saving a roast replaces its curve only: notes, roast date, favorite, colours, lot and live records stay.
    const item = mergeResave(
      savedFromGenerated(generated.kproText, intent, generated.curveName, generated.profile, savedId),
      prior,
    );
    const lot = lotId ? loadLots().find((l) => l.id === lotId) : undefined;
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
        const item = loadLibrary().find((p) => p.id === id);
        if (item) setLibrary(upsertProfile(withRoastRecord(item, rec)));
      }}
      onStoreRoast={(record, from) => {
        const { items, id } = storeRoastRecord(loadLibrary(), record, from, t("library.roast"));
        setLibrary(saveLibrary(items));
        return id;
      }}
      onAlert={() => go("roast", "roast")}
      visible={roast && (roastRoute === "roast" || (roastRoute === "library" && lastRoastMode.current === "roast"))}
      onShow={() => go("roast", "roast")}
      onSnapshot={setLiveSnapshot}
      onContinueInCoach={askCoach}
    >
    <div className="flex min-h-dvh flex-col lg:flex-row lg:gap-5 lg:p-5">
      <AppRail
        mode={mode}
        onMode={(m) => go(m)}
        libraryActive={roastRoute === "library"}
        onLibrary={() => {
          leaveScience();
          goRoute("library");
        }}
        onCoach={() => !coach && setCoach({ key: Date.now(), request: null })}
        onScience={() => !science && setScience({})}
        scienceActive={science != null}
        roastBadge={<LiveBadge hide={roast && roastRoute === "roast"} />}
        roaster={roasterId}
        onRoaster={pickRoaster}
        onWelcome={() => {
          clearMode();
          setMode(null);
        }}
      />
      {/* Phones and tablets: the header, the page and the Start bar stack as before. lg+: a column beside the rail. */}
      <div className="contents lg:flex lg:min-w-0 lg:max-w-[1760px] lg:flex-1 lg:flex-col lg:mx-auto">
      <PhoneHeader
        headerRef={headerRef}
        current={science ? "science" : mode}
        topLine={roast ? (roaster ? `${roaster.brand} ${roaster.model}` : "") : weekday}
        onPick={(m) => go(m)}
        scienceOpen={science != null}
        onScience={() => (science ? leaveScience() : setScience({}))}
        badge={<LiveBadge hide={roast} />}
        roaster={roasterId}
        onRoaster={pickRoaster}
        onWelcome={() => {
          clearMode();
          setMode(null);
        }}
      />
      <div aria-hidden="true" className="shrink-0 md:hidden" style={{ height: headerH }} />

      {/* Below lg one row sits at the bottom: the screen's own action and the coach button (App's floating button). */}
      <main className="flex min-h-0 flex-1 flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <Suspense fallback={null}>
        {science && (
          <SciencePage topic={science.topic ?? (mode === "roast" ? "roast" : "brew")} section={science.section} onClose={closeScience} />
        )}
        {/* Brew and Roast stay mounted behind Science (a running roast keeps listening). */}
        <div className={science ? "hidden" : "contents"} inert={science != null}>
        {roast && (
          <RoastWorkspace
            route={roastRoute}
            roasterSelect={<RoasterSelect value={roasterId} onChange={pickRoaster} className="max-w-[220px] text-right" />}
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
            library,
            lotId,
            onPatchProfile: (id, partial) => {
              const next = library.map((p) => (p.id === id ? { ...p, ...partial } : p));
              setLibrary(saveLibrary(next));
            },
            onSave: saveCurrent,
            onBrew: () => brewRoast({ kind: "generate" }),
            onRoastNow: async () => {
              const { generateProfile } = await import("./roast/lib/generate");
              const g = generateProfile(intent);
              setLivePreset({ key: String(Date.now()), name: g.curveName, kproText: g.kproText, intent });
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
              setLots(saveLots(next));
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
              setLibrary(saveLibrary(next));
            }}
            onOpen={openFromLibrary}
            onCompare={compareFromLibrary}
            onToggleFavorite={(id) => {
              const next = library.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p));
              setLibrary(saveLibrary(next));
            }}
            onPatch={(id, partial) => {
              const next = library.map((p) => (p.id === id ? { ...p, ...partial } : p));
              setLibrary(saveLibrary(next));
            }}
            onRename={(id, name) => {
              const next = library.map((p) => (p.id === id ? { ...p, curveName: name, name: name.replace(/\s+/g, "_").slice(0, 17) } : p));
              setLibrary(saveLibrary(next));
            }}
            onDelete={(id) => setLibrary(removeProfile(id))}
            onBrew={(item) => brewRoast({ kind: "library", id: item.id })}
            onRoastNow={(item) => {
              setLivePreset({ key: item.id + Date.now(), name: item.curveName || item.name, kproText: item.kproText, libraryId: item.id, intent: item.intent });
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
            library={library.filter(hasCurve)}
            openMine={openMine}
          />
        </div>
        </div>
        </Suspense>
      </main>
      </div>
      {sharedDialog}
      {followUp && (
        <SaveFollowUp
          lotName={lots.find((l) => l.id === followUp.lotId)?.name ?? ""}
          canDeduct={lots.find((l) => l.id === followUp.lotId)?.leftG !== undefined}
          onDeduct={(g) => {
            const next = deductBatch(lots, followUp.lotId, g);
            setLots(saveLots(next));
            // The plan as it is stored now; one deleted in another tab stays deleted.
            const saved = loadLibrary().find((p) => p.id === followUp.item.id);
            if (saved) setLibrary(upsertProfile({ ...saved, batchG: g }));
          }}
          onAddCoffee={() => onAddToCoffees(bagFromSaved(followUp.item))}
          onClose={() => setFollowUp(null)}
        />
      )}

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

      {/* Luci floats in the corner on every size and opens the coach. Hidden (menu) or under automation, phones get a
          round button with Luci's face instead; desktops always have Luci in the rail. */}
      {!coach && !luciHidden && !luciOff && (
        <LuciPet
          screen={science ? "science" : mode === "brew" ? "brew" : roastRoute}
          onAsk={() => setCoach({ key: Date.now(), request: null })}
        />
      )}
      {!coach && (luciHidden || luciOff) && (
        <button
          type="button"
          data-testid="coach-fab"
          aria-label={t("coach.fabLabel")}
          title={t("coach.fabLabel")}
          onClick={() => setCoach({ key: Date.now(), request: null })}
          className="fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[15] flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-accent-soft shadow-[var(--float-shadow)] ring-2 ring-accent lg:hidden"
        >
          <LuciFigure pose="front" avatar className="h-12 w-12" />
        </button>
      )}
    </div>
    </LiveSessionProvider>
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
