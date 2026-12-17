import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BrewIcon } from "../components/BrewIcon";
import BrewRecipeSheet from "../components/BrewRecipeSheet";
import { cupLot, offerSaveCoffee } from "../lib/afterSave";
import { AfterBrewSheet } from "../components/AfterBrewSheet";
import { BrewTimer } from "../components/BrewTimer";
import { ScaleButton } from "../components/ScalePanels";
import { pourBars, weekStrip } from "../lib/dashboard";
import { loadScaleAutoStart, saveScaleAutoStart } from "../lib/scale/prefs";
import { loadAfterTab, loadPendingRate, ratePending, savePendingRate, type AfterTab, type PendingRate } from "../lib/afterBrew";
import { loadExtractHistory } from "../lib/extract";
import { limitChips } from "../lib/chipLimit";
import { useMediaQuery } from "../../shared/hooks/useMediaQuery";
import { MyCoffees } from "../components/MyCoffees";
import { SaveCoffee } from "../components/SaveCoffee";
import {
  addCoffeeFromRoast,
  bagFromFields,
  findSameCoffee,
  lastTasteFor,
  loadCoffees,
  lotOf,
  newCoffeeId,
  removeCoffee,
  roastedAtFor,
  setCoffeeArchived,
  upsertCoffee,
  type Coffee,
} from "../lib/coffees";
import { biasedSetting, closestOffset, coffeeCalibration, nextDial, sameBand } from "../lib/dialIn";
import { journalForLot, loadJournal, recordBrew, recordExtract, recordTaste, removeJournalForLot, withTasteNotes, type JournalEntry } from "../lib/journal";
import { importPackExtras, packExtras } from "../lib/brewPack";
import { ratioFactor, tasteTips } from "../lib/taste";
import { loadTastes, type TasteEntry } from "../../shared/lib/tasteLog";
import { Button, Card, DraftNumber, Field, Pill, Row, Select, Toggle } from "../../shared/components/ui";
import {
  WATER_PICKS,
  isRecipe,
  loadWaterChoice,
  queryWater,
  saveWaterChoice,
  waterLabelKey,
  withPick,
  type WaterChoice,
} from "../lib/kitchenWater";
import { Phase } from "../../shared/components/Phase";
import { nextTab } from "../../shared/lib/tabs";
import { Carousel } from "../../shared/components/Carousel";
import { Short } from "../../shared/components/Short";
import { Info } from "../../shared/components/Info";
import { Explain } from "../../shared/components/Explain";
import { Sheet } from "../../shared/components/Sheet";
import { useLearningMode } from "../../shared/hooks/useLearningMode";
import { clock, coffeeSummary, cupSummary, degrees, kitchenSummary } from "../lib/phaseSummary";
import {
  BREW_METHODS,
  METHOD_NAME,
  bagBrewFields,
  defaultDays,
  defaultMethod,
  hasSavedBrewBag,
  leanFlavorsForVariety,
  loadBrewBag,
  defaultBrewBag,
  loadKitchenAltitudeM,
  saveBrewBag,
  saveKitchenAltitudeM,
  snapshotFromIntent,
  snapshotFromKpro,
  techniquesFor,
  type TechniqueMode,
  type BrewAttach,
  type BrewBag,
  type BrewMethod,
  type BrewRoastSnapshot,
} from "../lib/brewCatalogue";
import {
  BREWER_SIZES,
  CUSTOM_MAX_ML,
  CUSTOM_MIN_ML,
  brewerMlOf,
  clampCustomMl,
  hasCapacity,
  loadBrewerChoice,
  saveBrewerChoice,
  type BrewerChoice,
} from "../lib/brewerSizes";
import { attachKeyOf, doseForCup, drinkG, everydayTechniqueId, recommendBrew } from "../lib/brewRecommend";
import { loadBrewStyle, saveBrewStyle } from "../../shared/lib/brewStyle";
import { everydaySkips, techniqueDifficulty, type Difficulty } from "../lib/techniqueDifficulty";
import {
  blankRecipe,
  cloneFromCard,
  downloadText,
  importRecipes,
  loadMine,
  mineForMethod,
  recipeFileName,
  removeMine,
  serializePack,
  serializeRecipe,
  upsertMine,
  viewUserRecipe,
  type UserBrewRecipe,
} from "../lib/brewRecipes";
import { useI18n } from "../../i18n/LocaleContext";
import {
  defText,
  flavorLabel,
  grindLabel,
  grindTipLabel,
  originLabel,
  processLabel,
  restLabelFor,
  styleLabel,
  varietyLabel,
} from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { curveName, type RoastIntent } from "../../shared/lib/roastIntent";
import { parseKpro } from "../../shared/lib/kpro";
import {
  FLAVORS,
  ORIGINS,
  PROCESSES,
  STYLES,
  varietiesForSelect,
  originById,
  recommendFlavor,
  varietyById,
  type FlavorId,
  type RoastStyleId,
} from "../../shared/lib/knowledge";
import { GrinderPicker } from "../components/GrinderPicker";
import {
  grindNoteWithSetting,
  grinderById,
  grinderFitsMethod,
  loadGrinderOffset,
  loadKitchenGrinder,
  saveGrinderOffset,
  OFFSET_MAX,
  formatSetting,
  resolveGrindSetting,
  saveKitchenGrinder,
  withSettingAt,
  snapSetting,
} from "../lib/grinders";
import { withGrindSetting } from "../lib/brewSteps";
import { daysSinceRoast, roastDateFor, type SavedProfile } from "../../shared/lib/storage";
import { RoastDateField } from "../components/RoastDateField";
import { cardLink, recipeLink, recipeSummary } from "../lib/shareRecipe";
import { WhyLink } from "../../shared/components/WhyLink";
import { publishBrewScreen } from "../lib/ai/brewContext";
import { smoothBehavior } from "../../shared/lib/motion";

const PEEK_KEY = "kaffe.brew.peeked";
const RECIPE_PEEK_KEY = "kaffe.brew.peekedRecipes";

// The water sheet is rarely opened; keep it out of the first load.
const WaterTool = lazy(() => import("../components/WaterTool"));

type PhaseId = "coffee" | "kitchen" | "cup";
const PHASES: PhaseId[] = ["coffee", "kitchen", "cup"];
const CHIP_CLS = "flex h-9 max-w-[18ch] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold lg:max-w-[26ch]";
const SEE_ALL_CLS = "flex h-9 shrink-0 items-center rounded-full bg-card2 px-3.5 text-[13px] font-semibold text-fg";
/** The brewers shown first on wide screens; the rest sit behind a "more" tile. */
const LG_METHODS: BrewMethod[] = ["v60", "kalita", "chemex", "aeropress", "frenchpress", "moka", "espresso"];

export default function BrewPage({
  attach,
  setAttach,
  studioIntent,
  library,
  source,
  setSource,
  openMine,
  coffeesVersion = 0,
  coffeesNonce = 0,
}: {
  /** Which coffee the card is for: the bag you bought (default) or one of your roast profiles. */
  source: "coffees" | "bag" | "profile";
  setSource: (next: "coffees" | "bag" | "profile") => void;
  attach: BrewAttach;
  setAttach: (next: BrewAttach) => void;
  studioIntent: RoastIntent;
  library: SavedProfile[];
  /** A recipe that just arrived from a shared link: select it once it is saved. */
  openMine?: { id: string; method: BrewMethod };
  /** Bumped when My coffees changes outside Brew (a roast added from Roast): reload the list without re-mounting. */
  coffeesVersion?: number;
  /** Bumped to open the coffee section and scroll to it. */
  coffeesNonce?: number;
}) {
  const { t, locale } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const recipeFileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [mineItems, setMineItems] = useState<UserBrewRecipe[]>(() => loadMine());
  const [mineId, setMineId] = useState<string | undefined>();
  const [sheet, setSheet] = useState<UserBrewRecipe | null>(null);

  const studioSnap = useMemo(
    () => snapshotFromIntent(studioIntent, curveName(studioIntent)),
    [studioIntent],
  );
  const snap = resolveSnap(attach, studioSnap, library);

  const [kitchenM, setKitchenM] = useState<number | undefined>(() => loadKitchenAltitudeM());
  const [grinderId, setGrinderId] = useState<string | undefined>(() => loadKitchenGrinder());
  const [grinderOffset, setGrinderOffset] = useState<number>(() => loadGrinderOffset(loadKitchenGrinder()));
  const [scaleAuto, setScaleAuto] = useState(loadScaleAutoStart);
  const [waterChoice, setWaterChoiceState] = useState<WaterChoice>(loadWaterChoice);
  const water = queryWater(waterChoice);
  function setWaterChoice(next: WaterChoice) {
    setWaterChoiceState(next);
    saveWaterChoice(next);
  }
  const [method, setMethod] = useState<BrewMethod>(() => defaultMethod(snap?.brew ?? "filter"));
  const [daysTyped, setDaysTyped] = useState(() => daysSinceRoast(snap?.roastedOn) ?? defaultDays(snap?.drinkPlan ?? "rest"));
  const [looseStyle, setLooseStyle] = useState<RoastStyleId>(snap?.roastStyle ?? "light");
  const [doseTyped, setDoseTyped] = useState<number | undefined>();
  const [cupTarget, setCupTarget] = useState<number | undefined>();
  // The brewer size per method (AeroPress starts at the Original), kept on this device.
  const [brewerChoices, setBrewerChoices] = useState<Partial<Record<BrewMethod, BrewerChoice>>>({});
  const brewerChoice = brewerChoices[method] ?? loadBrewerChoice(method);
  const brewerMl = brewerMlOf(method, brewerChoice);
  function setBrewerChoice(next: BrewerChoice) {
    setBrewerChoices((c) => ({ ...c, [method]: next }));
    saveBrewerChoice(method, next);
  }
  const [ratioTyped, setRatio] = useState<number | undefined>();
  const [technique, setTechnique] = useState<string | undefined>();
  const [techMode, setTechMode] = useState<TechniqueMode>(() => loadBrewStyle());
  const roastTab = source;
  const setRoastTab = setSource;
  const [grindOffKey, setGrindOffKey] = useState<string>();
  const [ratioOffKey, setRatioOffKey] = useState<string>();
  const [pendingSetting, setPendingSetting] = useState<number>();
  const [timerOpen, setTimerOpen] = useState(false);
  const recipeRef = useRef<HTMLElement>(null);
  const [bag, setBag] = useState<BrewBag>(() => loadBrewBag());
  const [coffees, setCoffees] = useState<Coffee[]>(() => loadCoffees());
  useEffect(() => {
    if (coffeesVersion > 0) setCoffees(loadCoffees());
  }, [coffeesVersion]);
  const [coffeeId, setCoffeeId] = useState<string | undefined>();
  const [editingCoffee, setEditingCoffee] = useState(false);
  const [newName, setNewName] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [journal, setJournal] = useState<JournalEntry[]>(() => loadJournal());
  const [tastes, setTastes] = useState<TasteEntry[]>(() => loadTastes());
  const [waterOpen, setWaterOpen] = useState(false);
  const [waterPickOpen, setWaterPickOpen] = useState(false);
  const [afterOpen, setAfterOpen] = useState<{ tab: AfterTab } | null>(null);
  // A finished brew that has not been rated: the Start bar offers "Rate" for 12 h, until saved or dismissed.
  const [pending, setPending] = useState<PendingRate | null>(loadPendingRate);
  function openAfter(tab?: AfterTab) {
    setAfterOpen({ tab: tab ?? loadAfterTab(loadExtractHistory().length) });
  }
  function finishRate() {
    if (!pending) return;
    const next = { ...pending, done: true };
    setPending(next);
    savePendingRate(next);
  }
  const [stepsOpen, setStepsOpen] = useState(false);
  const [learning] = useLearningMode();
  // Checkout-style phases: a returning user (a saved bag or coffee) starts with all closed; a first run is walked through.
  const [returning] = useState(() => hasSavedBrewBag() || loadCoffees().some((c) => !c.archived));
  // Phones keep one phase open at a time; with room (lg) any number may be open.
  const [openPhases, setOpenPhases] = useState<PhaseId[]>(() => (returning ? [] : ["coffee"]));
  const lg = useMediaQuery("(min-width: 1024px)");
  // lg+: the seven everyday brewers and a "+N more" tile; the picked brewer always shows.
  const [allMethods, setAllMethods] = useState(false);
  const lgMethods = allMethods
    ? BREW_METHODS
    : BREW_METHODS.filter((m) => LG_METHODS.includes(m.id)).map((m, i, all) =>
        i === all.length - 1 && !LG_METHODS.includes(method) ? (BREW_METHODS.find((x) => x.id === method) ?? m) : m,
      );
  const md = useMediaQuery("(min-width: 768px)");
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [guided, setGuided] = useState(!returning);
  const [packNote, setPackNote] = useState<string | null>(null);
  const activeCoffee = coffees.find((c) => c.id === coffeeId);

  const attachKey = attachKeyOf(attach);
  useEffect(() => {
    const next = resolveSnap(attach, studioSnap, library);
    setMethod(defaultMethod(next?.brew ?? "filter"));
    setDaysTyped(daysSinceRoast(next?.roastedOn) ?? defaultDays(next?.drinkPlan ?? "rest"));
    setLooseStyle(next?.roastStyle ?? "light");
    setDose(undefined);
    setRatio(undefined);
    setTechnique(undefined);
    setMineId(undefined);
  }, [attachKey, attach, studioSnap, library]);

  function setDose(next: number | undefined) {
    setDoseTyped(next);
    setCupTarget(undefined);
  }

  const usingBag = roastTab !== "profile";
  // A bag's roast date is saved, so its rest days count up on their own from one day to the next.
  const bagDays = daysSinceRoast(bag.roastedOn);
  const days = usingBag && bagDays != null ? Math.min(60, bagDays) : daysTyped;
  function setDays(next: number) {
    setDaysTyped(next);
    if (!usingBag) return;
    commitBag({ ...bag, roastedOn: roastDateFor(next) });
  }
  /** Keep the bag and, when a saved coffee is in use, that coffee in step. */
  function commitBag(next: BrewBag) {
    setBag(next);
    saveBrewBag(next);
    if (activeCoffee) setCoffees(upsertCoffee({ ...activeCoffee, bag: next }, coffees));
  }
  const style = usingBag ? bag.roastStyle : (snap?.roastStyle ?? looseStyle);
  const bagFields = bagBrewFields(bag);
  // Flavor pills score the bag like Generate scores a roast; with no origin picked, nothing origin-specific applies.
  const bagOrigin = bag.originId
    ? originById(bag.originId)
    : { ...ORIGINS[0], id: "unknown", density: bagFields.densityClass ?? "medium" };
  const cardRatio = useMemo(
    () =>
      recommendBrew({
        method,
        roastStyle: usingBag ? bag.roastStyle : (snap?.roastStyle ?? looseStyle),
        drinkPlan: usingBag ? "rest" : (snap?.drinkPlan ?? "rest"),
        daysSinceRoast: days,
        kitchenAltitudeM: kitchenM,
        process: usingBag ? bag.process : snap?.process,
        flavors: usingBag ? bagFields.flavors : snap?.flavors,
        technique,
        techniqueMode: techMode,
      }).ratioN,
    [method, usingBag, bag, snap, looseStyle, days, kitchenM, technique, techMode],
  );
  // The latest tasted brew of the active coffee drives the card's grind and ratio until the user undoes it.
  const dialRows = useMemo(
    () => (activeCoffee && usingBag ? journalForLot(lotOf(activeCoffee.id), journal) : []),
    [activeCoffee, usingBag, journal],
  );
  const dialNext = useMemo(() => nextDial(dialRows), [dialRows]);
  const dialKey = dialNext ? `${dialNext.from.lot}|${dialNext.from.at}` : undefined;
  // This coffee's calibration against Kaffe's model carries over to any recipe within the same grind band.
  const calib = useMemo(() => coffeeCalibration(dialRows, grinderId), [dialRows, grinderId]);
  const calibHere = calib && sameBand(calib, method) ? calib : undefined;
  const autoRatio =
    calibHere?.strength && ratioOffKey !== dialKey
      ? Math.round(cardRatio * ratioFactor(calibHere.strength, method) * 10) / 10
      : undefined;
  const ratio = ratioTyped ?? autoRatio;
  const dose = cupTarget != null ? doseForCup(method, cupTarget, ratio ?? cardRatio) : doseTyped;
  const brewInput = {
    method,
    roastStyle: style,
    drinkPlan: usingBag ? "rest" : (snap?.drinkPlan ?? "rest"),
    daysSinceRoast: days,
    kitchenAltitudeM: kitchenM,
    process: usingBag ? bag.process : snap?.process,
    flavors: usingBag ? bagFields.flavors : snap?.flavors,
    densityClass: usingBag ? bagFields.densityClass : snap?.densityClass,
    varietyName: usingBag ? bagFields.varietyName : snap?.varietyName,
    beanSize: usingBag ? bagFields.beanSize : snap?.beanSize,
    coffeeG: dose,
    ratio,
    locale,
    roastBrew: usingBag ? undefined : snap?.brew,
    water,
    brewerMl,
  } as const;
  const recipe = useMemo(
    () => cardFor(brewInput, technique, techMode),
    [method, style, snap, days, kitchenM, dose, ratio, technique, techMode, usingBag, bag, locale, water, cupTarget, brewerMl],
  );
  // Difficulty badge per technique, and what Everyday leaves out of the tuned pick for this coffee.
  const techInfo = useMemo(() => {
    const out: Record<string, { d: Difficulty; timeS: number }> = {};
    for (const x of techniquesFor(method, locale)) {
      const r = cardFor(brewInput, x.id, "tuned");
      out[x.id] = { d: techniqueDifficulty(r.steps), timeS: r.timeS };
    }
    return out;
  }, [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget, brewerMl]);
  const difficulty = useMemo(
    () => Object.fromEntries(Object.entries(techInfo).map(([k, v]) => [k, v.d])) as Record<string, Difficulty>,
    [techInfo],
  );
  const tunedCard = useMemo(
    () => recommendBrew({ ...brewInput, technique: undefined, techniqueMode: "tuned" }),
    [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget, brewerMl],
  );
  const everydayCard = useMemo(
    () => recommendBrew({ ...brewInput, technique: undefined, techniqueMode: "everyday" }),
    [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget, brewerMl],
  );
  const tunedDiffers = tunedCard.technique != null && tunedCard.technique !== everydayCard.technique;
  const skipKinds = tunedDiffers ? everydaySkips(tunedCard.steps, everydayCard.steps) : [];
  const skipsLine = skipKinds.length
    ? t("brew.style.skips", {
        things: new Intl.ListFormat(locale === "es" ? "es" : "en", { style: "long", type: "conjunction" }).format(
          skipKinds.map((k) => t(`brew.skip.${k}` as MessageKey)),
        ),
        name: techniquesFor(method, locale).find((x) => x.id === tunedCard.technique)?.name ?? "",
      })
    : undefined;
  const restShown = restLabelFor(
    locale,
    usingBag ? "rest" : (snap?.drinkPlan ?? "rest"),
    days,
    style,
    method,
  );
  const mine = mineItems.find((r) => r.id === mineId && r.method === method);
  const lotKey = activeCoffee && usingBag ? lotOf(activeCoffee.id) : usingBag ? `bag:${bag.originId ?? "-"}:${bag.varietyId ?? "-"}:${bag.roastStyle}` : attachKeyOf(attach);
  const lotLabel = activeCoffee && usingBag ? activeCoffee.name : usingBag ? bagFields.varietyName ?? t("brew.thisBag") : snap?.label;
  const shown = mine ? viewUserRecipe(mine, kitchenM, locale, brewerMl) : recipe;
  // The floating coach button reads this when it opens, and steps aside while the timer is up.
  // Phones: the banner's Start is the one on screen; the sticky bar takes over once it has scrolled away.
  const [heroStart, setHeroStart] = useState<HTMLElement | null>(null);
  const [heroStartOn, setHeroStartOn] = useState(true);
  useEffect(() => {
    if (!heroStart || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setHeroStartOn(e.isIntersecting), { rootMargin: "-72px 0px -96px 0px" });
    io.observe(heroStart);
    return () => io.disconnect();
  }, [heroStart]);
  const nonce0 = useRef(coffeesNonce);
  useEffect(() => {
    if (coffeesNonce === nonce0.current) return;
    setOpenPhases((p) => (p.includes("coffee") ? p : [...p, "coffee"]));
    const id = window.setTimeout(() => document.getElementById("brew-phases")?.scrollIntoView({ behavior: smoothBehavior(), block: "start" }), 80);
    return () => window.clearTimeout(id);
  }, [coffeesNonce]);
  useEffect(() => {
    publishBrewScreen(() => ({ recipe: shown, coffee: activeCoffee, journal }));
  });
  useEffect(() => () => publishBrewScreen(null), []);
  const otherWarnings = shown.warnings.filter(
    (w) =>
      w !== recipe.restWarn &&
      w !== restShown.restWarn &&
      w !== t("brew.warnAltitude") &&
      w !== t("brew.warnSca", { boil: shown.boilC?.toFixed(1) ?? "" }) &&
      w !== t("brew.warnCapped", { wanted: shown.wantedC.toFixed(0) }),
  );
  const mineOnMethod = mineForMethod(method, mineItems);
  const techniques = techniquesFor(method, locale);
  const aboutRecipe = mine ? undefined : techniques.find((x) => x.id === recipe.technique)?.blurb;
  const methodInfo = BREW_METHODS.find((m) => m.id === method);

  // The link is built ahead of the tap: Safari only opens the share sheet straight from a click.
  const shareItem = useMemo(() => {
    if (mine) return mine;
    const tech = techniquesFor(recipe.method, locale).find((x) => x.id === recipe.technique);
    const name = tech?.name ?? BREW_METHODS.find((m) => m.id === recipe.method)?.name ?? recipe.method;
    return { ...cloneFromCard(recipe, name), flavor: tech?.flavor ?? "", mechanic: tech?.mechanic ?? "" };
  }, [mine, recipe, locale]);
  const [shareUrl, setShareUrl] = useState<string>();
  const [shareNote, setShareNote] = useState<string>();
  useEffect(() => {
    // A built-in card shares only its numbers; My recipes carry their own step text.
    if (!mine) {
      setShareUrl(cardLink(recipe, window.location.href));
      return;
    }
    let live = true;
    setShareUrl(undefined);
    void recipeLink(mine, window.location.href).then((url) => live && setShareUrl(url));
    return () => {
      live = false;
    };
  }, [mine, recipe]);
  useEffect(() => {
    if (!shareNote) return;
    const id = window.setTimeout(() => setShareNote(undefined), 3500);
    return () => window.clearTimeout(id);
  }, [shareNote]);

  function shareRecipe() {
    if (!shareUrl) return;
    const text = t("share.text", { summary: recipeSummary(shareItem) });
    if (typeof navigator.share === "function") {
      navigator.share({ title: shareItem.name, text, url: shareUrl }).catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        void copyShare(text, shareUrl);
      });
      return;
    }
    void copyShare(text, shareUrl);
  }

  async function copyShare(text: string, url: string) {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setShareNote(t("share.copied"));
    } catch {
      setShareNote(t("share.failed"));
    }
  }

  const openMineKey = openMine?.id;
  useEffect(() => {
    if (!openMine) return;
    setMineItems(loadMine());
    setMethod(openMine.method);
    setTechnique(undefined);
    setMineId(openMine.id);
    // Show what was opened (from the coach, a shared link): the recipe card, not the top of the page.
    window.setTimeout(() => recipeRef.current?.scrollIntoView({ behavior: smoothBehavior(), block: "start" }), 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMineKey]);

  function patchKitchen(raw: string) {
    if (raw === "") {
      setKitchenM(undefined);
      saveKitchenAltitudeM(undefined);
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const next = Math.max(0, Math.min(4500, n));
    setKitchenM(next);
    saveKitchenAltitudeM(next);
  }

  function patchGrinder(id: string | undefined) {
    const next = id || undefined;
    setGrinderId(next);
    saveKitchenGrinder(next);
    setGrinderOffset(loadGrinderOffset(next));
  }

  function patchOffset(delta: number) {
    setGrindOffKey(dialKey);
    const next = Math.max(-OFFSET_MAX, Math.min(OFFSET_MAX, grinderOffset + delta));
    setGrinderOffset(next);
    saveGrinderOffset(grinderId, next);
  }

  const grindAt = (offsetSteps: number) =>
    resolveGrindSetting(grinderId, method, shown.grind, {
      coffeeG: shown.coffeeG,
      cardDoseG: shown.cardDoseG,
      nudgeT: shown.grindNudgeT,
      offsetSteps,
    });
  const baseGrind = grindAt(grinderOffset);
  const autoBias = calibHere?.grindBias != null && baseGrind && grindOffKey !== dialKey ? calibHere.grindBias : undefined;
  const grindSetting = autoBias != null && baseGrind ? withSettingAt(baseGrind, biasedSetting(baseGrind, autoBias)) : baseGrind;
  // "Brew this again" picks the grinder offset whose setting lands nearest the old brew's.
  useEffect(() => {
    if (pendingSetting == null) return;
    const off = closestOffset(pendingSetting, (o) => grindAt(o)?.at);
    setGrinderOffset(off);
    saveGrinderOffset(grinderId, off);
    setPendingSetting(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSetting]);
  const grindShown = grindNoteWithSetting(shown.grindNote, grindSetting);
  const settingValue = grindSetting
    ? formatSetting(grindSetting.at, grindSetting.grinder.kind, grindSetting.grinder)
    : undefined;
  const settingClicks = grindSetting?.grinder.kind === "clicks";
  const steps = useMemo(
    () =>
      withGrindSetting(
        shown.steps,
        locale,
        shown.grind,
        settingValue != null ? { value: settingValue, clicks: settingClicks } : undefined,
      ),
    [shown.steps, shown.grind, locale, settingValue, settingClicks],
  );
  const kitchenGrinder = grinderById(grinderId);

  async function importKpro(file: File) {
    try {
      const text = await file.text();
      const profile = parseKpro(text, file.name);
      setAttach({ kind: "kpro", snapshot: snapshotFromKpro(profile) });
      setRoastTab("profile");
      setImportError(null);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Could not read that .kpro");
    }
  }

  async function importRecipeFile(file: File) {
    try {
      const text = await file.text();
      const extras = importPackExtras(text);
      if (extras.coffees || extras.journal) {
        setCoffees(loadCoffees());
        setJournal(loadJournal());
        setPackNote(t("coffees.imported", { coffees: extras.coffees, journal: extras.journal }));
      } else {
        setPackNote(null);
      }
      const added = importRecipes(text);
      const next = loadMine();
      setMineItems(next);
      const match = added.find((r) => r.method === method) ?? added[0];
      if (match) {
        setMethod(match.method);
        setMineId(match.id);
        setTechnique(undefined);
      }
      setRecipeError(null);
    } catch (e) {
      setRecipeError(e instanceof Error ? e.message : "Could not read that recipe file");
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const files = [...e.dataTransfer.files];
    const kpro = files.find((f) => /\.kpro$/i.test(f.name));
    const json = files.find((f) => /\.json$/i.test(f.name));
    if (kpro) void importKpro(kpro);
    else if (json) void importRecipeFile(json);
    else setImportError("Drop a .kpro roast or a .json recipe.");
  }

  function openBlankSheet() {
    setMineId(undefined);
    setSheet(blankRecipe(method));
  }

  function pickMethod(id: BrewMethod) {
    setMethod(id);
    setDose(undefined);
    setRatio(undefined);
    setTechnique(undefined);
    setMineId(undefined);
  }

  /** Tuned / Everyday switch: a saved coffee keeps its own choice, otherwise it is the global preference. */
  function chooseStyle(next: TechniqueMode) {
    setTechMode(next);
    setTechnique(undefined);
    setMineId(undefined);
    if (activeCoffee && usingBag) {
      const last = activeCoffee.last ? { ...activeCoffee.last, technique: undefined } : undefined;
      setCoffees(upsertCoffee({ ...activeCoffee, techniqueMode: next, last }, coffees));
    } else {
      saveBrewStyle(next);
    }
  }

  function openCreateSheet(techniqueId: string) {
    const card = techniqueId !== recipe.technique
      ? recommendBrew({ ...brewInput, technique: techniqueId })
      : recipe;
    const name = techniques.find((t) => t.id === techniqueId)?.name ?? methodInfo?.name ?? method;
    setMineId(undefined);
    setTechnique(techniqueId);
    setSheet(cloneFromCard(card, t("brew.myName", { name })));
  }

  function saveSheet(next: UserBrewRecipe) {
    const items = upsertMine(next);
    setMineItems(items);
    setMethod(next.method);
    setMineId(next.id);
    setTechnique(undefined);
    setSheet(null);
  }

  function patchBag(partial: Partial<BrewBag>) {
    commitBag({ ...bag, ...partial });
    setTechnique(undefined);
  }

  /** Flavour goals edited from My coffees: saved on the coffee, and the card re-picks its recipe when it is the one in use. */
  function setCoffeeGoals(c: Coffee, flavors: FlavorId[]) {
    const next = { ...c, bag: { ...c.bag, flavors } };
    setCoffees(upsertCoffee(next, coffees));
    if (c.id === coffeeId) {
      setBag(next.bag);
      saveBrewBag(next.bag);
      setTechnique(undefined);
    }
  }

  function toggleBagFlavor(id: FlavorId) {
    const has = bag.flavors.includes(id);
    const flavors = has ? bag.flavors.filter((f) => f !== id) : [...bag.flavors, id].slice(-2);
    patchBag({ flavors });
  }

  function setBagOrigin(id: string) {
    if (!id) {
      patchBag({ originId: undefined });
      return;
    }
    const origin = originById(id);
    const varietyId = origin.suggestedVarietyId ?? "unknown";
    patchBag({
      originId: id,
      process: origin.typicalProcess,
      farmAltitudeM: origin.typicalAltitude,
      varietyId,
      flavors: leanFlavorsForVariety(varietyId),
    });
  }

  function setBagVariety(id: string) {
    patchBag({
      varietyId: id,
      flavors: leanFlavorsForVariety(id),
    });
  }

  function deleteMine(id: string) {
    const items = removeMine(id);
    setMineItems(items);
    if (mineId === id) setMineId(undefined);
    setSheet(null);
  }

  const selectValue = attach.kind === "library" ? attach.id : attach.kind;
  function pickCoffee(c: Coffee) {
    setCoffeeId(c.id);
    setBag(c.bag);
    saveBrewBag(c.bag);
    setDose(undefined);
    setRatio(undefined);
    setMineId(undefined);
    setTechnique(undefined);
    const mode = c.techniqueMode ?? loadBrewStyle();
    setTechMode(mode);
    const l = c.last;
    if (!l) return;
    setMethod(l.method);
    if (l.mineId && mineItems.some((r) => r.id === l.mineId && r.method === l.method)) setMineId(l.mineId);
    else if (l.technique && mode === "tuned") setTechnique(l.technique);
    setGrinderId(l.grinderId);
    saveKitchenGrinder(l.grinderId);
    const off = l.grinderOffset ?? loadGrinderOffset(l.grinderId);
    setGrinderOffset(off);
    saveGrinderOffset(l.grinderId, off);
  }

  /**
   * Open a coffee's recipe from the dial-in panel. `entry` supplies method, recipe, dose and grinder.
   * `suggestion` lets the grind and ratio follow the next-brew suggestion; `again` reproduces the entry as brewed.
   */
  function applyDial(c: Coffee, entry: JournalEntry, mode: { suggestion: boolean }) {
    setCoffeeId(c.id);
    setBag(c.bag);
    saveBrewBag(c.bag);
    setEditingCoffee(false);
    setTechMode(c.techniqueMode ?? loadBrewStyle());
    setMethod(entry.method);
    setMineId(undefined);
    setTechnique(undefined);
    if (entry.mineId && mineItems.some((r) => r.id === entry.mineId && r.method === entry.method)) setMineId(entry.mineId);
    else if (entry.technique) {
      setTechMode("tuned");
      setTechnique(entry.technique);
    }
    setDose(entry.doseG);
    setGrinderId(entry.grinderId);
    saveKitchenGrinder(entry.grinderId);
    const next = nextDial(journalForLot(lotOf(c.id), journal));
    if (mode.suggestion && next) {
      setRatio(next.ratio.to);
      setGrindOffKey(undefined);
      setRatioOffKey(undefined);
    } else {
      setRatio(Math.round(entry.ratio * 10) / 10);
      const key = next ? `${next.from.lot}|${next.from.at}` : undefined;
      setGrindOffKey(key);
      setRatioOffKey(key);
      if (entry.setting != null) setPendingSetting(entry.setting);
    }
    // Stay on My coffees (the saved coffee stays in use) and bring the updated recipe into view.
    setRoastTab("coffees");
    window.setTimeout(() => recipeRef.current?.scrollIntoView({ behavior: smoothBehavior(), block: "start" }), 80);
  }

  /** Stop using the saved coffee but keep the bag on screen, so it can be tweaked and saved as a new coffee. */
  function stopUsingCoffee() {
    setCoffeeId(undefined);
    setEditingCoffee(false);
  }

  /** Start a new coffee: nothing selected, the bag back to its defaults. */
  function newCoffee() {
    const b = defaultBrewBag();
    setCoffeeId(undefined);
    setBag(b);
    saveBrewBag(b);
    setNewName("");
    setEditingCoffee(false);
    setRoastTab("bag");
  }

  function editCoffee(c: Coffee) {
    pickCoffee(c);
    setEditingCoffee(true);
    setRoastTab("bag");
  }

  function toggleArchive(c: Coffee) {
    setCoffees(setCoffeeArchived(c.id, !c.archived, coffees));
    if (c.id === coffeeId && !c.archived) setCoffeeId(undefined);
  }

  function deleteCoffee(c: Coffee) {
    if (!window.confirm(t("coffees.confirmDelete"))) return;
    setCoffees(removeCoffee(c.id, coffees));
    setJournal(removeJournalForLot(lotOf(c.id), journal));
    if (c.id === coffeeId) setCoffeeId(undefined);
  }

  function lastUsed(): Coffee["last"] {
    return {
      method,
      mineId: mine?.id,
      technique: mine ? undefined : shown.technique,
      grinderId,
      grinderOffset: grinderId ? grinderOffset : undefined,
    };
  }

  function saveAsCoffee(): Coffee {
    const name = newName.trim() || defaultCoffeeName;
    const same = findSameCoffee(coffees, name, bag);
    const c: Coffee = same ?? { id: newCoffeeId(), name, bag, createdAt: new Date().toISOString(), last: lastUsed() };
    if (!same) setCoffees(upsertCoffee(c, coffees));
    setCoffeeId(c.id);
    setNewName("");
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
    return c;
  }
  /** The coffee saved from the after-brew sheet a moment ago: the page state has not caught up yet. */
  const sheetCoffee = useRef<Coffee | undefined>(undefined);
  /** The attached library roast, when there is one, and the coffee already saved from it. */
  const profileItem = attach.kind === "library" ? library.find((p) => p.id === attach.id) : undefined;
  const profileCoffee = profileItem ? coffees.find((c) => c.fromRoast === profileItem.id) : undefined;
  /** The bag the Profile tab's roast stands for: the library item's or Generate's intent, else the imported profile. */
  const profileBag: BrewBag | undefined = (() => {
    const intent = profileItem?.intent ?? (attach.kind === "generate" ? studioIntent : undefined);
    if (intent) {
      return bagFromFields({
        roastStyle: intent.roastStyle,
        process: intent.process,
        farmAltitudeM: intent.altitudeM,
        originId: intent.originId,
        varietyId: intent.varietyId,
        roastedOn: profileItem?.roastedOn,
      });
    }
    return snap
      ? bagFromFields({ roastStyle: snap.roastStyle, process: snap.process, farmAltitudeM: snap.farmAltitudeM, roastedOn: snap.roastedOn })
      : undefined;
  })();
  const profileDefaultName = profileItem ? profileItem.name || profileItem.curveName : snap?.label || t("brew.thisBag");
  function openCoffeeFromProfile(c: Coffee) {
    pickCoffee(c);
    setRoastTab("coffees");
  }
  function saveFromProfile() {
    if (!profileBag) return;
    const name = newName.trim() || profileDefaultName;
    let c: Coffee;
    if (profileItem) {
      const i = profileBag;
      const added = addCoffeeFromRoast(
        {
          roastId: profileItem.id,
          name,
          roastedAt: roastedAtFor(profileItem),
          originId: i.originId,
          varietyId: i.varietyId,
          process: i.process,
          altitudeM: i.farmAltitudeM,
          roastStyle: i.roastStyle,
        },
        coffees,
      );
      c = added.existed ? added.coffee : { ...added.coffee, last: lastUsed() };
      setCoffees(upsertCoffee(c, added.items));
    } else {
      const same = findSameCoffee(coffees, name, profileBag);
      c = same ?? { id: newCoffeeId(), name, bag: profileBag, createdAt: new Date().toISOString(), last: lastUsed() };
      if (!same) setCoffees(upsertCoffee(c, coffees));
    }
    setNewName("");
    openCoffeeFromProfile(c);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  }
  const defaultCoffeeName =
    (bag.originId ? originLabel(bag.originId, t, originById(bag.originId).name) : bagFields.varietyName) || t("brew.thisBag");
  // A loose bag with something filled in can be kept; the default process alone is not enough.
  const canSaveBag =
    roastTab === "bag" &&
    !activeCoffee &&
    !!(bag.originId || (bag.varietyId && bag.varietyId !== "unknown") || bag.roastedOn || bag.process !== "washed");

  const pendingEntry = pending ? loadJournal().find((e) => e.at === pending.at && (!pending.lot || e.lot === pending.lot)) : undefined;
  const pa = pendingEntry?.actual;
  // The reading is of the brew that was weighed, when one was.
  const extractRecipe = {
    method,
    coffeeG: pa?.doseG ?? shown.coffeeG,
    waterG: pa?.waterG ?? shown.waterG,
    bypassG: pa ? undefined : shown.bypassG,
    technique: shown.technique,
    grind: shown.grind,
    grindSetting,
    timeS: pa?.timeS ?? shown.timeS,
    kettleC: shown.kettleC,
    boilC: shown.boilC,
    cappedByBoil: shown.cappedByBoil,
  };

  /** The brew on the card as a journal entry, when a saved coffee is in use. */
  function journalEntry(): JournalEntry | undefined {
    const coffee = sheetCoffee.current ?? activeCoffee;
    if (!coffee || !usingBag) return undefined;
    const water = shown.waterG + (shown.bypassG ?? 0);
    return {
      at: new Date().toISOString(),
      lot: lotOf(coffee.id),
      method,
      recipe: brewTitle,
      doseG: shown.coffeeG,
      waterG: water,
      ratio: shown.coffeeG > 0 ? water / shown.coffeeG : shown.ratioN,
      grind: shown.grind,
      modelAt: baseGrind?.at,
      goals: usingBag && bag.flavors?.length ? bag.flavors : undefined,
      setting: grindSetting ? snapSetting(grindSetting.at, grindSetting.grinder.kind) : undefined,
      settingLabel: grindSetting?.label,
      grinderId: grindSetting ? grinderId : undefined,
      grinderName: grindSetting?.grinder.name,
      technique: mine ? undefined : shown.technique,
      mineId: mine?.id,
      kettleC: shown.kettleC,
      timeS: shown.timeS,
    };
  }

  /** A brew finished or a cup was tasted: remember what was used with this coffee. */
  function rememberLast() {
    if (activeCoffee && usingBag) setCoffees(upsertCoffee({ ...activeCoffee, last: lastUsed() }, coffees));
  }

  const lastCup = activeCoffee && usingBag && !editingCoffee ? lastTasteFor(lotOf(activeCoffee.id), tastes) : undefined;
  const lastTips = lastCup
    ? tasteTips(lastCup.balance, lastCup.strength, { grind: shown.grind, ratioN: shown.ratioN, method, setting: grindSetting })
    : [];

  const brewTitle = `${methodInfo?.name ?? method}${
    mine ? ` · ${mine.name}` : shown.technique ? ` · ${techniques.find((x) => x.id === shown.technique)?.name ?? ""}` : ""
  }`;

  // The recipe carousel: the suggested technique first, then the rest, then My recipes, then community ones.
  const selKey = mine ? `mine:${mine.id}` : `tech:${shown.technique ?? ""}`;
  // Cross-fade the card when the style switch or a pick re-renders it in place.
  const [swap, setSwap] = useState(false);
  const firstSel = useRef(true);
  const fadeKey = `${selKey}|${shown.everyday ? "e" : "t"}`;
  useEffect(() => {
    if (firstSel.current) {
      firstSel.current = false;
      return;
    }
    setSwap(true);
    let b = 0;
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setSwap(false))));
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [fadeKey]);
  /** Static metadata only: no recipe is computed for the grid. */
  const gridSections = useMemo(() => {
    const techs = techniquesFor(method, locale);
    const tag = (m: (typeof techs)[number]) => {
      const first = m.flavor.split(/\s*[·/,]\s*/)[0];
      return [m.timeS ? clock(m.timeS) : undefined, first || undefined].filter(Boolean).join(" · ");
    };
    return { techs, tag };
  }, [method, locale]);
  const recipeItems = (() => {
    type Item = { key: string; name: string; meta: string; on: boolean; suggested?: boolean; select: () => void; techId?: string; mineItem?: UserBrewRecipe; community?: boolean; gridMeta?: string; divider?: undefined };
    type Divider = { key: string; divider: string };
    const out: (Item | Divider)[] = [];
    const techItem = (m: (typeof techniques)[number]): Item => ({
      key: `tech:${m.id}`,
      name: m.name,
      meta: [techInfo[m.id] && clock(techInfo[m.id].timeS), techInfo[m.id] && t(`brew.difficulty.${techInfo[m.id].d}` as MessageKey)]
        .filter(Boolean)
        .join(" · "),
      techId: m.id,
      community: m.community,
      gridMeta: gridSections.tag(m),
      on: !mine && recipe.technique === m.id,
      suggested: recipe.suggestedTechnique === m.id,
      select: () => {
        setMineId(undefined);
        setTechnique(m.id);
      },
    });
    // Everyday lists the method's standard technique only (plus the selected one); own recipes always stay.
    const pool =
      techMode === "everyday" && techniques.some((m) => m.everyday)
        ? techniques.filter((m) => m.everyday || (!mine && recipe.technique === m.id))
        : techniques;
    const first = pool.filter((m) => recipe.suggestedTechnique === m.id);
    // The standard technique sits right after the one suggested for this coffee.
    const own = [
      ...pool.filter((m) => m.everyday && !m.community && !first.includes(m)),
      ...pool.filter((m) => !m.everyday && !m.community && !first.includes(m)),
    ];
    for (const m of [...first, ...own]) out.push(techItem(m));
    if (mineOnMethod.length) out.push({ key: "d-mine", divider: t("brew.mine") });
    for (const r of mineOnMethod) {
      out.push({
        key: `mine:${r.id}`,
        name: r.name,
        meta: clock(r.timeS),
        mineItem: r,
        gridMeta: clock(r.timeS),
        on: mineId === r.id,
        select: () => setMineId(r.id),
      });
    }
    const community = pool.filter((m) => m.community && !first.includes(m));
    if (community.length) out.push({ key: "d-comm", divider: t("recipePage.community") });
    for (const m of community) out.push(techItem(m));
    return out;
  })();
  const pages = recipeItems.filter((x): x is Extract<(typeof recipeItems)[number], { select: () => void }> => !("divider" in x && x.divider));
  const activeIdx = Math.max(0, pages.findIndex((x) => x.on));
  const tabDomId = (i: number) => `recipe-tab-${i}`;
  // Below lg: one row of chips (a carousel on phones). lg+ lists the recipes in a card beside the page.
  const showChips = pages.length > 1 || (pages.length === 1 && techniques.length > 1);
  const chipsOn = showChips && !lg;
  const everydayId = everydayTechniqueId(method);
  const recipeGroups = [
    ["suggested", t("brew.forYourCoffee"), pages.filter((x) => x.suggested)],
    ["everyday", t("brew.style.everydayShort"), pages.filter((x) => x.techId && x.techId === everydayId && !x.suggested)],
    ["techs", method === "switch" ? t("brew.switchValve") : t("brew.compRecipe"), pages.filter((x) => x.techId && x.techId !== everydayId && !x.suggested && !x.community)],
    ["mine", t("brew.mine"), pages.filter((x) => x.mineItem)],
    ["community", t("recipePage.community"), pages.filter((x) => x.community && !x.suggested)],
  ] as const;
  // The "see all" grid: an overlay under the chip row. Picking a far recipe fades, jumps without scrolling, fades back.
  const [gridOpen, setGridOpen] = useState(false);
  const [gridMounted, setGridMounted] = useState(false);
  const gridBtn = useRef<HTMLButtonElement>(null);
  const gridPanel = useRef<HTMLDivElement>(null);
  const [gridMax, setGridMax] = useState<number>();
  function openGrid() {
    // Bring the chip row up if it is low on the screen, then size the panel to the room under it (above the Start bar).
    const btn = gridBtn.current;
    if (btn) {
      let r = btn.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.45) {
        window.scrollBy({ top: r.top - 96, behavior: "auto" });
        r = btn.getBoundingClientRect();
      }
      const bar = window.matchMedia("(min-width: 768px)").matches ? 0 : 76;
      setGridMax(Math.max(160, Math.min(window.innerHeight * 0.6, window.innerHeight - r.bottom - bar - 12)));
    }
    setGridMounted(true);
    setGridOpen(true);
  }
  function closeGrid(refocus = true) {
    setGridOpen(false);
    if (refocus) gridBtn.current?.focus({ preventScroll: true });
  }
  function pickFromGrid(i: number) {
    closeGrid();
    pages[i]?.select();
  }
  useEffect(() => {
    if (!gridOpen) return;
    const el = gridPanel.current;
    window.setTimeout(() => el?.querySelector<HTMLElement>("[aria-current='true'], button")?.focus({ preventScroll: true }), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      closeGrid();
    };
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node;
      if (gridPanel.current?.contains(n) || gridBtn.current?.contains(n)) return;
      closeGrid(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridOpen]);

  function togglePhase(id: PhaseId) {
    setOpenPhases((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : lg ? [...cur, id] : [id]));
  }
  /** "Next" (or "Done" on the last phase) while a first run is being walked through. */
  function phaseNext(id: PhaseId) {
    if (!guided || lg) return undefined;
    const i = PHASES.indexOf(id);
    const last = i === PHASES.length - 1;
    return (
      <Button
        size="sm"
        onClick={() => {
          if (last) {
            setOpenPhases([]);
            setGuided(false);
          } else setOpenPhases([PHASES[i + 1]]);
        }}
      >
        {last ? t("brew.phase.done") : t("brew.phase.next")}
      </Button>
    );
  }

  const coffeeName = usingBag
    ? (activeCoffee?.name ?? (bag.originId ? originLabel(bag.originId, t, originById(bag.originId).name) : undefined))
    : snap?.label;
  const coffeeSum = coffeeSummary({
    name: coffeeName,
    variety: usingBag && bag.varietyId && bag.varietyId !== "unknown" ? bagFields.varietyName : undefined,
    process: usingBag ? processLabel(bag.process, t) : snap?.process ? processLabel(snap.process, t) : undefined,
    roast: styleLabel(style, t),
    days,
  });
  const kitchenSum = kitchenSummary({
    grinder: kitchenGrinder ? kitchenGrinder.brand : undefined,
    water: t("brew.waterIs", { name: t(waterLabelKey(waterChoice.pick) as MessageKey) }),
    altitudeM: kitchenM,
  });
  const cupSum = cupSummary({
    doseG: shown.coffeeG,
    ratio: shown.ratio,
    cupG: cupTarget ?? drinkG(method, shown.coffeeG, shown.ratioN),
    cupWord: t("brew.inCupShort"),
  });
  // The dot means a warning the card already shows: a boil that caps or lowers the temperature, or a grinder that does
  // not suit the brewer. An unset altitude or "not sure" water is a valid answer, not missing input.
  const kitchenNeeds =
    shown.cappedByBoil ||
    (shown.boilC != null && shown.boilC < 92 && method !== "espresso" && method !== "coldbrew") ||
    (kitchenGrinder != null && !grinderFitsMethod(kitchenGrinder, method));

  const CHIP_MAX = 16;
  const chipItems = md ? limitChips(recipeItems, CHIP_MAX, selKey) : recipeItems;
  const chipsCut = md && pages.length > CHIP_MAX;
  const tablistEl = (
      <div
        role="tablist"
        aria-label={t("common.recipe")}
        className="contents"
        onKeyDown={(e) => {
          const to = nextTab(activeIdx, pages.length, e.key);
          if (to === activeIdx || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          pages[to].select();
          window.setTimeout(() => document.getElementById(tabDomId(to))?.focus(), 0);
        }}
      >
        {chipItems.map((it) => {
          if ("divider" in it && it.divider) {
            return (
              <span key={it.key} role="presentation" className="shrink-0 snap-start self-center px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                {it.divider}
              </span>
            );
          }
          const i = pages.findIndex((p) => p.key === it.key);
          const item = pages[i];
          if (!item) return null;
          return (
            <button
              key={item.key}
              id={tabDomId(i)}
              type="button"
              role="tab"
              aria-selected={item.on}
              aria-controls="recipe-panel"
              tabIndex={item.on ? 0 : -1}
              data-on={item.on || undefined}
              onClick={item.select}
              className={`${CHIP_CLS} snap-start ${item.on ? "bg-accent text-on-accent" : "bg-card text-label"}`}
            >
              {item.suggested && (
                <>
                  <span aria-hidden="true" className="text-[11px]">★</span>
                  <span className="sr-only">{t("brew.forYourCoffee")}</span>
                </>
              )}
              <span className="truncate">{item.name}</span>
            </button>
          );
        })}
      </div>
  );


  const phasesEl = (
      <div id="brew-phases" className="scroll-mt-24 space-y-2 lg:space-y-4">
        <Phase
          tone="orange"
          title={t("brew.yourCoffee")}
          summary={coffeeSum}
          open={lg || openPhases.includes("coffee")}
          fixed={lg}
          onToggle={() => togglePhase("coffee")}
          needs={restShown.restWarn ? t("brew.phase.needs") : undefined}
          explain={{
            title: t("brew.yourCoffee"),
            body: (
              <>
                {roastTab === "bag" && <p className="mb-2">{t("brew.bagHelp")}</p>}
                <p>{restShown.restLabel}</p>
              </>
            ),
          }}
          footer={phaseNext("coffee")}
        >
          <div className="mb-2 flex rounded-lg bg-card2 p-0.5">
            {(
              [
                ["coffees", t("coffees.tab")],
                ["bag", t("brew.thisBag")],
                ["profile", t("brew.profile")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={roastTab === id}
                className={`flex-1 rounded-md px-3 py-2 text-[13px] font-semibold ${
                  roastTab === id ? "bg-accent text-on-accent" : "text-muted"
                }`}
                onClick={() => {
                  setRoastTab(id);
                  setTechnique(undefined);
                  setEditingCoffee(false);
                  setNewName("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {roastTab === "profile" ? (
            <>
              <Card>
                <Row label={t("brew.attached")}>
                  <select
                    value={selectValue}
                    onChange={(e) => setAttach(parseAttach(e.target.value, attach))}
                    className="w-full max-w-none appearance-none bg-transparent text-left text-[15px] font-medium text-accent-ink outline-none sm:max-w-[240px] sm:text-right"
                  >
                    <option value="generate">{t("brew.currentGenerate")}</option>
                    <option value="none">{t("brew.noRoast")}</option>
                    {attach.kind === "kpro" && <option value="kpro">{snap?.label ?? t("brew.importedKpro")}</option>}
                    {library.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.curveName}
                      </option>
                    ))}
                  </select>
                </Row>
                {snap ? (
                  <Row label={t("brew.plannedAs")} last={!snap.flavors.length}>
                    <span className="text-[15px] text-fg">
                      {styleLabel(snap.roastStyle, t)}
                      {snap.level != null ? ` L${snap.level.toFixed(1)}` : ""} · {cap(snap.drinkPlan)} ·{" "}
                      {cap(snap.brew)}
                      {snap.varietyName ? ` · ${snap.varietyName}` : ""}
                    </span>
                  </Row>
                ) : (
                  <Row label={t("studio.roastStyle")} last>
                    <div className="flex w-full rounded-lg bg-card2 p-0.5 sm:w-auto">
                      {STYLES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`flex-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold sm:flex-none ${
                            looseStyle === s.id ? "bg-accent text-on-accent" : "text-muted"
                          }`}
                          onClick={() => setLooseStyle(s.id)}
                        >
                          {styleLabel(s.id, t)}
                        </button>
                      ))}
                    </div>
                  </Row>
                )}
                {snap != null && snap.flavors.length > 0 && (
                  <Row label={t("brew.flavorGoal")} last>
                    <span className="text-[15px] text-fg">
                      {snap.flavors.map((id) => flavorLabel(id, t)).join(" · ")}
                    </span>
                  </Row>
                )}
              </Card>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-5 text-center ${
                  dragging ? "border-accent bg-card2" : "border-line bg-card"
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".kpro"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void importKpro(file);
                    e.target.value = "";
                  }}
                />
                <div className="text-[13px] font-medium text-fg">{t("brew.dropKpro")}</div>
                <div className="mt-0.5 text-[12px] text-muted">{t("brew.orImport")}</div>
              </label>
              {importError && <p className="mt-2 px-1 text-[12px] text-red">{importError}</p>}
            </>
          ) : roastTab === "coffees" ? (
            <MyCoffees
              coffees={coffees}
              activeId={coffeeId}
              journal={withTasteNotes(journal, tastes)}
              onPick={pickCoffee}
              onNew={newCoffee}
              onStop={stopUsingCoffee}
              onApply={applyDial}
              onGoals={setCoffeeGoals}
              onEdit={editCoffee}
              onArchive={toggleArchive}
              onDelete={deleteCoffee}
            />
          ) : (
            <>
              {activeCoffee && editingCoffee && (
                <Card className="mb-2 p-4">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {t("coffees.editing", { name: activeCoffee.name })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={activeCoffee.name}
                      onChange={(e) => setCoffees(upsertCoffee({ ...activeCoffee, name: e.target.value }, coffees))}
                      placeholder={t("coffees.namePh")}
                      aria-label={t("coffees.name")}
                      className="min-w-0 flex-1 rounded-xl bg-card2 px-3 py-2 text-[14px] text-fg outline-none placeholder:text-muted"
                    />
                    <button
                      type="button"
                      className="rounded-xl bg-accent px-4 py-2 text-[13px] font-semibold text-on-accent"
                      onClick={() => {
                        setEditingCoffee(false);
                        setRoastTab("coffees");
                      }}
                    >
                      {t("coffees.done")}
                    </button>
                  </div>
                </Card>
              )}
              {activeCoffee && !editingCoffee && (
                <Card className="mb-2 flex items-center gap-2 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted">{t("coffees.inUse")}</span>
                    <span className="block truncate text-[14px] font-medium text-fg">{activeCoffee.name || t("brew.thisBag")}</span>
                  </span>
                  <button type="button" className="shrink-0 rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-medium text-accent-ink" onClick={newCoffee}>
                    {t("coffees.newShort")}
                  </button>
                  <button type="button" className="shrink-0 rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-medium text-label" onClick={stopUsingCoffee}>
                    {t("coffees.stop")}
                  </button>
                </Card>
              )}
              <Card>
                <Row label={t("brew.roast")}>
                  <div className="flex w-full rounded-lg bg-card2 p-0.5 sm:w-auto">
                    {STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`flex-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold sm:flex-none ${
                          bag.roastStyle === s.id ? "bg-accent text-on-accent" : "text-muted"
                        }`}
                        onClick={() => patchBag({ roastStyle: s.id })}
                      >
                        {styleLabel(s.id, t)}
                      </button>
                    ))}
                  </div>
                </Row>
                <Row label={t("studio.origin")}>
                  <Select value={bag.originId ?? ""} onChange={setBagOrigin}>
                    <option value="">{t("origin.unknown")}</option>
                    {ORIGINS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {originLabel(o.id, t, o.name)}
                      </option>
                    ))}
                  </Select>
                </Row>
                <Row label={t("studio.variety")}>
                  <Select value={bag.varietyId ?? "unknown"} onChange={setBagVariety}>
                    {varietiesForSelect((v) => varietyLabel(v.id, t, v.name), locale).map((v) => (
                      <option key={v.id} value={v.id}>
                        {varietyLabel(v.id, t, v.name)}
                      </option>
                    ))}
                  </Select>
                </Row>
                <Row label={t("studio.process")}>
                  <Select
                    value={bag.process}
                    onChange={(id) => patchBag({ process: id as BrewBag["process"] })}
                  >
                    {PROCESSES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {processLabel(p.id, t)}
                      </option>
                    ))}
                  </Select>
                </Row>
                <Row label={t("brew.farmM")} last inline>
                  <input
                    type="number"
                    min={0}
                    max={4500}
                    step={50}
                    placeholder={t("brew.altPh", { m: 1800 })}
                    value={bag.farmAltitudeM ?? ""}
                    onChange={(e) => {
                      if (e.target.value === "") {
                        patchBag({ farmAltitudeM: undefined });
                        return;
                      }
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) patchBag({ farmAltitudeM: Math.max(0, Math.min(4500, n)) });
                    }}
                    className="w-24 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
                  />
                </Row>
              </Card>
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between px-1">
                  <h4 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.iWant")}</h4>
                  <span className="rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted">
                    {bag.flavors.length}/2
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {FLAVORS.map((f) => {
                    const idx = bag.flavors.indexOf(f.id);
                    const selected = idx >= 0;
                    const rec = recommendFlavor(
                      f.id,
                      bag.process,
                      bag.roastStyle,
                      bagOrigin,
                      bag.varietyId ? varietyById(bag.varietyId) : undefined,
                      bagFields.densityClass,
                    );
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleBagFlavor(f.id)}
                        className={`relative flex items-center gap-2.5 rounded-2xl bg-card py-2.5 pr-7 pl-3 text-left sm:block sm:p-3 ${
                          selected ? "ring-2 ring-accent" : ""
                        }`}
                      >
                        {selected && (
                          <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-accent">
                            {idx + 1}
                          </span>
                        )}
                        <div className="text-xl leading-none">{f.icon}</div>
                        <div className="min-w-0">
                          <div className="text-[13px] leading-tight font-semibold sm:mt-1">{flavorLabel(f.id, t)}</div>
                          <Pill tone={rec === "recommended" ? "green" : rec === "avoid" ? "orange" : "muted"}>
                            {rec === "recommended"
                              ? t("common.recommended")
                              : rec === "avoid"
                                ? t("common.notRecommended")
                                : t("common.neutral")}
                          </Pill>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
          {lastCup && (
            <Card className="mt-2 space-y-1 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("coffees.lastCup")}</div>
              <p className="text-[13px] leading-relaxed text-fg">
                {t("coffees.lastCupLine", {
                  date: new Date(lastCup.at).toLocaleDateString(locale === "es" ? "es" : "en"),
                  method: METHOD_NAME[lastCup.method] ?? lastCup.method,
                  balance: t(`taste.balance.${lastCup.balance}` as MessageKey),
                  strength: t(`taste.strength.${lastCup.strength}` as MessageKey),
                })}
                {lastCup.stars ? ` · ${"★".repeat(lastCup.stars)}` : ""}
                {lastCup.flavors?.length ? ` · ${lastCup.flavors.map((f) => t(`flavor.${f}` as MessageKey)).join(", ")}` : ""}
                {lastCup.note ? ` · ${lastCup.note}` : ""}
              </p>
              <div className="pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("coffees.next")}</div>
              {lastTips.map((tip) => (
                <p key={tip.key} className="text-[13px] leading-relaxed text-fg">
                  {t(tip.key, tip.vars?.grind ? { ...tip.vars, grind: grindTipLabel(tip.vars, t) } : tip.vars)}
                </p>
              ))}
            </Card>
          )}
          <Card className="mt-2">
            <Row label={t("brew.days")} last inline>
              <RoastDateField days={days} onChange={setDays} />
            </Row>
          </Card>
          {restShown.restWarn && (
            <div className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
              <Short text={restShown.restWarn} />
            </div>
          )}
          {/* One Save block for a bag and a profile, last in the card: name it, then save. */}
          {roastTab === "bag" &&
            (canSaveBag ? (
              <SaveCoffee name={newName} onName={setNewName} placeholder={defaultCoffeeName} onSave={saveAsCoffee} />
            ) : activeCoffee ? (
              <SaveCoffee
                name=""
                onName={() => {}}
                placeholder=""
                onSave={() => {}}
                existing={{
                  label: justSaved ? t("coffees.saved") : t("coffees.savedAs", { name: activeCoffee.name }),
                  onOpen: () => setRoastTab("coffees"),
                }}
              />
            ) : null)}
          {roastTab === "profile" && attach.kind !== "none" && profileBag && (
            <SaveCoffee
              name={newName}
              onName={setNewName}
              placeholder={profileDefaultName}
              onSave={saveFromProfile}
              existing={profileCoffee ? { onOpen: () => openCoffeeFromProfile(profileCoffee) } : undefined}
              hint={profileItem ? undefined : t("coffees.linkHint")}
            />
          )}
        </Phase>
        <Phase
          tone="teal"
          title={t("brew.kitchen")}
          summary={kitchenSum}
          open={openPhases.includes("kitchen")}
          onToggle={() => togglePhase("kitchen")}
          needs={kitchenNeeds ? t("brew.phase.needs") : undefined}
          explain={{
            title: t("brew.kitchen"),
            body: (
              <>
                <p>{t("scale.autoStartHelp")}</p>
                {grindSetting && <p className="mt-1">{t("grinders.offsetHelp")}</p>}
                {kitchenGrinder?.note && <p className="mt-1">{kitchenGrinder.note}</p>}
              </>
            ),
          }}
          footer={phaseNext("kitchen")}
        >
          <Card>
            <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <div className="text-[15px] text-fg">{t("brew.kitchenAlt")}</div>
                <div className={`mt-0.5 text-[12px] leading-snug ${shown.boilC != null ? "text-muted" : "text-orange"}`}>
                  {shown.boilC != null ? t("brew.boilsAt", { c: shown.boilC.toFixed(1) }) : <Short text={t("brew.altHint")} />}{" "}
                  <WhyLink target={{ topic: "brew", section: "altitude" }} />
                </div>
              </div>
              <label className="flex shrink-0 items-baseline gap-1 rounded-lg bg-card2 px-2.5 py-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={4500}
                  step={50}
                  placeholder="—"
                  value={kitchenM ?? ""}
                  onChange={(e) => patchKitchen(e.target.value)}
                  aria-label={t("studio.altitude")}
                  className="w-16 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
                />
                <span className="text-[13px] text-muted">m</span>
              </label>
            </div>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => (isRecipe(waterChoice.pick) ? setWaterOpen(true) : setWaterPickOpen(true))}
            className="flex min-h-11 w-full items-center gap-3 border-b border-line px-4 py-2.5 text-left"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-accent-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />
            </svg>
            <span className="shrink-0 text-[15px] text-fg">{t("brew.water")}</span>
            <span className="min-w-0 flex-1 truncate text-right text-[15px] text-accent-ink">
              {t(waterLabelKey(waterChoice.pick) as MessageKey)}
            </span>
            <span className="text-muted" aria-hidden="true">▸</span>
          </button>
          <ScaleButton variant="row" />
            <div className="border-t border-line" />
            <Row inline label={t("scale.autoStart")}>
              <Toggle
                on={scaleAuto}
                onChange={(v) => {
                  setScaleAuto(v);
                  saveScaleAutoStart(v);
                }}
              />
            </Row>
            <Row inline label={t("grinders.label")} last={!grindSetting}>
              <GrinderPicker value={grinderId} onChange={patchGrinder} method={method} />
            </Row>
            {grindSetting && (
              <Row inline label={t("grinders.offset")} last>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="-"
                    disabled={grinderOffset <= -OFFSET_MAX}
                    onClick={() => patchOffset(-1)}
                    className="h-7 w-7 rounded-full bg-card2 text-[16px] disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-[14px] tabular-nums">
                    {grinderOffset > 0 ? `+${grinderOffset}` : grinderOffset}
                  </span>
                  <button
                    type="button"
                    aria-label="+"
                    disabled={grinderOffset >= OFFSET_MAX}
                    onClick={() => patchOffset(1)}
                    className="h-7 w-7 rounded-full bg-card2 text-[16px] disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </Row>
            )}
          </Card>
          {kitchenGrinder && !grinderFitsMethod(kitchenGrinder, method) && (
            <div className="mt-1 px-1 text-[12px] leading-relaxed text-orange">
              <Short text={t("grinders.notEspresso", { name: `${kitchenGrinder.brand} ${kitchenGrinder.name}` })} />
            </div>
          )}
          {shown.cappedByBoil ? (
            <div className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
              <Short text={t("brew.warnCapped", { wanted: shown.wantedC.toFixed(0) })} />
            </div>
          ) : (
            shown.boilC != null &&
            shown.boilC < 92 &&
            method !== "espresso" &&
            method !== "coldbrew" && (
              <div className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
                <Short text={t("brew.warnSca", { boil: shown.boilC.toFixed(1) })} />
              </div>
            )
          )}
        </Phase>
        <Phase
          tone="blue"
          title={t("brew.cup")}
          summary={cupSum}
          open={openPhases.includes("cup")}
          onToggle={() => togglePhase("cup")}
          explain={{
            title: t("brew.cup"),
            body: (
              <>
                <p>{t("brew.cupHelp")}</p>
                {hasCapacity(method) && <p className="mt-2">{t("brew.brewerHelp")}</p>}
              </>
            ),
          }}
          footer={phaseNext("cup")}
        >
          <Card>
            <Row label={t("brew.dose")} inline>
              <DraftNumber
                key={`${method}-dose`}
                value={mine ? shown.coffeeG : (dose ?? recipe.coffeeG)}
                disabled={Boolean(mine)}
                step={0.5}
                onChange={setDose}
                onEmpty={() => setDose(undefined)}
                className="w-20 bg-transparent text-right text-[15px] text-fg outline-none disabled:text-muted"
              />
            </Row>
            <Row label={t("brew.ratio")} inline>
              <DraftNumber
                key={`${method}-ratio`}
                value={mine ? shown.ratioN : (ratio ?? recipe.ratioN)}
                disabled={Boolean(mine)}
                step={method === "espresso" ? 0.1 : 0.5}
                onChange={(v) => {
                  setRatioOffKey(dialKey);
                  setRatio(v);
                }}
                onEmpty={() => {
                  setRatioOffKey(dialKey);
                  setRatio(undefined);
                }}
                className="w-20 bg-transparent text-right text-[15px] text-fg outline-none disabled:text-muted"
              />
            </Row>
            <Row label={t("brew.inCup")} last={!hasCapacity(method) || Boolean(mine)} inline>
              <span className="flex items-baseline gap-1">
                <DraftNumber
                  key={`${method}-cup`}
                  value={cupTarget ?? Math.round(drinkG(method, shown.coffeeG, shown.ratioN))}
                  disabled={Boolean(mine)}
                  step={5}
                  onChange={(n) => setCupTarget(Math.max(10, Math.min(1500, n)))}
                  onEmpty={() => setCupTarget(undefined)}
                  className="w-20 bg-transparent text-right text-[15px] text-fg outline-none disabled:text-muted"
                />
                <span className="text-[12px] text-muted">g</span>
              </span>
            </Row>
            {hasCapacity(method) && !mine && (
              <Row label={t("brew.brewerSize")} last={brewerChoice.kind !== "custom"} inline>
                <select
                  value={brewerChoice.kind === "preset" ? (brewerChoice.id ?? "none") : brewerChoice.kind}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "none") setBrewerChoice({ kind: "none" });
                    else if (v === "custom") setBrewerChoice({ kind: "custom", ml: brewerChoice.ml ?? brewerMl ?? 500 });
                    else {
                      const size = BREWER_SIZES[method]?.find((x) => x.id === v);
                      if (size) setBrewerChoice({ kind: "preset", id: size.id, ml: size.ml });
                    }
                  }}
                  className="appearance-none bg-transparent text-right text-[15px] font-medium text-accent-ink outline-none"
                >
                  {BREWER_SIZES[method]?.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {x.ml} ml
                    </option>
                  ))}
                  <option value="custom">{t("brew.brewerCustom")}</option>
                  <option value="none">{t("brew.brewerNone")}</option>
                </select>
              </Row>
            )}
            {hasCapacity(method) && !mine && brewerChoice.kind === "custom" && (
              <Row label={t("brew.brewerMl")} last inline>
                <span className="flex items-baseline gap-1">
                  <DraftNumber
                    key={`${method}-brewer-ml`}
                    value={brewerChoice.ml ?? 500}
                    step={50}
                    onChange={(n) => setBrewerChoice({ kind: "custom", ml: clampCustomMl(n) })}
                    onEmpty={() => setBrewerChoice({ kind: "custom", ml: 500 })}
                    className="w-20 bg-transparent text-right text-[15px] text-fg outline-none"
                  />
                  <span className="text-[12px] text-muted">ml ({CUSTOM_MIN_ML}–{CUSTOM_MAX_ML})</span>
                </span>
              </Row>
            )}
          </Card>
          {!mine && shown.capacity?.concentrated && shown.bypassG != null && (
            <div className="mt-2 px-1 text-[12px] leading-relaxed text-muted">
              <Short text={t("brew.brewerNote", { brew: shown.waterG, top: shown.bypassG })} />
            </div>
          )}
          {(mine || cupTarget != null) && (
            <div className="mt-2 px-1 text-[12px] leading-relaxed text-muted">
              <Short text={mine ? t("brew.cupMine") : t("brew.cupScaled", { cup: cupTarget ?? 0, coffee: shown.coffeeG, ratio: shown.ratio })} />
            </div>
          )}
        </Phase>
      </div>
  );
  const recipeExplain = (
          <Explain title={t("common.recipe")}>
            <div className="space-y-2">
              {!mine && techniques.length > 0 && (
                <p>
                  {!tunedDiffers ? t("brew.style.same") : skipsLine ?? t("brew.style.numbers")}
                  {difficulty[shown.technique ?? ""] && (
                    <span className="ml-1.5 rounded-full bg-card2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-label">
                      {t(`brew.difficulty.${difficulty[shown.technique ?? ""]}` as MessageKey)}
                    </span>
                  )}
                </p>
              )}
              {aboutRecipe && <p>{aboutRecipe}</p>}
              <div className="divide-y divide-line">
                <Field compact label={t("common.water")} value={shown.kettleNote} />
                <Field compact label={t("common.grind")} value={grindShown} />
                <Field compact label={t("common.rest")} value={restShown.restLabel} />
                {mine?.flavor && <Field compact label={t("common.flavor")} value={mine.flavor} />}
                {mine?.mechanic && <Field compact label={t("common.how")} value={mine.mechanic} />}
                {!mine && recipe.technique && techniques.length > 0 && (
                  <Field
                    compact
                    label={t("common.recipe")}
                    value={`${techniques.find((m) => m.id === recipe.technique)?.flavor ?? ""} · ${
                      techniques.find((m) => m.id === recipe.technique)?.mechanic ?? recipe.technique
                    }`}
                  />
                )}
                {shown.origin && <Field compact label={t("common.source")} value={shown.origin} />}
                {shown.gaggiuino && <Field compact label="Gaggiuino" value={shown.gaggiuino} />}
              </div>
              <p className="font-semibold text-label">{t("common.why")}</p>
              {shown.why.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <Pill tone="orange">{t("common.notALock")}</Pill>
              <p className="text-[11px]">
                {t("brew.sourcesLabel")} {shown.sources.join(" · ")} · <WhyLink target={{ topic: "brew", section: "competition" }} />
              </p>
              <p>{t("brew.mineHelp")}</p>
            </div>
          </Explain>
  );
  const styleSwitch = (hero: boolean) =>
    !mine && techniques.length > 0 ? (
            <>
              <div role="radiogroup" aria-label={t("brew.style.label")} className={hero ? "flex shrink-0 rounded-full bg-white/15 p-1" : "ml-auto flex shrink-0 rounded-lg bg-card2 p-0.5"}>
                {(
                  [
                    ["everyday", t("brew.style.everydayShort"), t("brew.style.everyday")],
                    ["tuned", t("brew.style.tunedShort"), t("brew.style.tuned")],
                  ] as const
                ).map(([id, label, long]) => {
                  const on = techMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={long}
                      onClick={() => chooseStyle(id)}
                      className={`relative font-semibold before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] ${
                        hero
                          ? `h-9 rounded-full px-4 text-[14px] ${on ? "bg-on-hero text-hero" : "text-hero-muted"}`
                          : `h-8 rounded-md px-2 text-[12px] min-[360px]:px-3 min-[360px]:text-[13px] ${on ? "bg-accent text-on-accent" : "text-muted"}`
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </>
    ) : null;
  const actionBtns = (hero: boolean) => (
      <div className={`flex shrink-0 items-center ${hero ? "" : !mine && techniques.length > 0 ? "" : "ml-auto"}`}>
        {mine && (
          <>
            <IconBtn hero={hero} label={t("common.edit")} onClick={() => (setMineId(mine.id), setSheet(mine))}>
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </IconBtn>
            <IconBtn hero={hero} label={t("common.export")} onClick={() => downloadText(recipeFileName(mine), serializeRecipe(mine))}>
              <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
            </IconBtn>
            <IconBtn hero={hero} label={t("common.delete")} onClick={() => deleteMine(mine.id)} danger>
              <path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" />
            </IconBtn>
          </>
        )}
        {!mine && recipe.technique && (
          <IconBtn hero={hero} label={t("brew.duplicate")} onClick={() => openCreateSheet(recipe.technique ?? "")}>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </IconBtn>
        )}
        <IconBtn hero={hero} label={t("share.button")} onClick={shareRecipe} disabled={!shareUrl}>
          <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </IconBtn>
      </div>
  );
  const dialNotes = (autoBias != null || autoRatio != null) && (
          <div className="space-y-0.5 px-1 pb-2 text-[12px] leading-relaxed text-accent-ink">
            {autoBias != null && grindSetting && (
              <p>
                {t("brew.dial.grind", {
                  to: grindSetting.label.split(" · ")[0],
                  bias: autoBias > 0 ? `+${autoBias}` : String(autoBias),
                })}{" "}
                <button type="button" className="font-semibold underline" onClick={() => setGrindOffKey(dialKey)}>
                  {t("brew.dial.undo")}
                </button>
              </p>
            )}
            {autoRatio != null && calibHere?.strength && (
              <p>
                {t("brew.dial.ratio", {
                  to: autoRatio,
                  strength: t(`taste.strength.${calibHere.strength}` as MessageKey),
                })}{" "}
                <button type="button" className="font-semibold underline" onClick={() => setRatioOffKey(dialKey)}>
                  {t("brew.dial.undo")}
                </button>
              </p>
            )}
          </div>
  );
  const recipeStatus = (
    <>
        {recipeError && <p className="mb-1 px-1 text-[12px] text-red">{recipeError}</p>}
        {packNote && <p className="mb-1 px-1 text-[12px] text-green">{packNote}</p>}
    </>
  );
  const shareNoteEl = shareNote && (
          <p role="status" className="mt-1 px-1 text-[12px] text-green">
            {shareNote}
          </p>
  );
  const warningsEl = otherWarnings.length > 0 && (
        <Card className="space-y-2 p-4">
          {otherWarnings.map((w) =>
            w === t("warn.hardWater") ? (
              <div key={w} className="text-[13px] leading-relaxed text-orange">
                <Short text={w} />{" "}
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setWaterPickOpen(true)}
                  className="font-semibold underline"
                >
                  {t("brew.water")}
                </button>
              </div>
            ) : (
              <div key={w} className="text-[13px] leading-relaxed text-orange">
                <Short text={w} />
              </div>
            ),
          )}
        </Card>
  );
  const overlays = (
    <>
      <input
        ref={recipeFileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importRecipeFile(file);
          e.target.value = "";
        }}
      />
      {afterOpen && (
        <AfterBrewSheet
          initialTab={afterOpen.tab}
          noBrew={!pendingEntry}
          saveCoffee={
            offerSaveCoffee({ usingBag, hasActiveCoffee: !!activeCoffee })
              ? {
                  name: newName,
                  onName: setNewName,
                  placeholder: defaultCoffeeName,
                  days,
                  onDays: setDays,
                  save: () => {
                    const c = saveAsCoffee();
                    sheetCoffee.current = c;
                    return { lot: cupLot({ savedCoffeeId: c.id, lotKey }), lotLabel: c.name };
                  },
                }
              : undefined
          }
          canDismiss={ratePending(pending)}
          extractRecipe={extractRecipe}
          taste={{
            lot: lotKey,
            lotLabel,
            method,
            technique: shown.technique,
            grind: shown.grind,
            setting: grindSetting,
            ratioN: shown.ratioN,
            tunedHint:
              shown.everyday && tunedDiffers && !mine
                ? { name: techniques.find((x) => x.id === tunedCard.technique)?.name ?? "" }
                : undefined,
            onTryTuned: () => {
              chooseStyle("tuned");
              setAfterOpen(null);
              window.scrollTo({ top: 0, behavior: smoothBehavior() });
            },
            onSaved: (taste) => {
              setTastes(loadTastes());
              const entry = journalEntry();
              if (entry) {
                setJournal(
                  recordTaste(entry.lot, { balance: taste.balance, strength: taste.strength, stars: taste.stars, note: taste.note, flavors: taste.flavors }, entry, new Date(), journal),
                );
              }
              rememberLast();
            },
          }}
          onExtract={(x) => {
            // Same entry the taste joined: the brew that just finished, else the newest one of this coffee.
            const coffee = sheetCoffee.current ?? activeCoffee;
            if (!coffee || !usingBag) return;
            const lot = lotOf(coffee.id);
            const items = loadJournal();
            const at = pending?.at && items.some((e) => e.lot === lot && e.at === pending.at) ? pending.at : items.find((e) => e.lot === lot)?.at;
            if (at) setJournal(recordExtract(lot, at, x, items));
          }}
          onSaved={() => {
            sheetCoffee.current = undefined;
            finishRate();
          }}
          onDismiss={() => finishRate()}
          onClose={() => setAfterOpen(null)}
        />
      )}

      {waterOpen && (
        <Suspense fallback={null}>
          <WaterTool choice={waterChoice} onChange={setWaterChoice} onClose={() => setWaterOpen(false)} />
        </Suspense>
      )}
      {waterPickOpen && (
        <Sheet onClose={() => setWaterPickOpen(false)} labelledBy="brew-water-title" className="max-h-[88vh] max-w-md bg-card">
          {(close) => (
            <>
              <div data-sheet-drag className="px-5 pt-3 pb-2">
                <h3 id="brew-water-title" className="text-[18px] font-semibold text-fg">
                  {t("brew.water")}
                </h3>
              </div>
              <div role="radiogroup" aria-labelledby="brew-water-title" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
                {WATER_PICKS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={waterChoice.pick === id}
                    onClick={() => {
                      setWaterChoice(withPick(waterChoice, id));
                      // A recipe goes straight to its grams; the tap options are done.
                      if (isRecipe(id)) {
                        setWaterPickOpen(false);
                        setWaterOpen(true);
                      } else close();
                    }}
                    className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[15px] ${
                      waterChoice.pick === id ? "bg-card2 text-fg" : "text-label"
                    }`}
                  >
                    {t(waterLabelKey(id) as MessageKey)}
                    {waterChoice.pick === id && <span className="text-accent-ink" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
              <div className="px-5 pt-2 pb-4">
                <Button variant="secondary" className="w-full" onClick={close}>
                  {t("common.close")}
                </Button>
              </div>
            </>
          )}
        </Sheet>
      )}

      {timerOpen && (
        <BrewTimer
          method={method}
          title={brewTitle}
          subtitle={`${shown.coffeeG} g · ${shown.waterG + (shown.bypassG ?? 0)} g · ${shown.kettleC.toFixed(0)} °C · ${grindLabel(shown.grind, t)}${
            grindSetting ? ` · ${grindSetting.label}` : ""
          }`}
          about={aboutRecipe}
          steps={steps}
          totalS={shown.timeS}
          doseG={shown.coffeeG}
          waterG={shown.waterG + (shown.bypassG ?? 0)}
          onClose={() => setTimerOpen(false)}
          onDone={(actual, tab) => {
            const entry = journalEntry();
            if (entry) setJournal(recordBrew(actual ? { ...entry, actual } : entry, journal));
            rememberLast();
            setTimerOpen(false);
            const next: PendingRate = { at: entry?.at ?? new Date().toISOString(), lot: entry?.lot };
            setPending(next);
            savePendingRate(next);
            openAfter(tab);
          }}
        />
      )}

      {/* Phones: the recipe and Start stay under your thumb instead of five screens down. */}
      <div
        data-testid="brew-start-bar"
        inert={heroStartOn}
        aria-hidden={heroStartOn || undefined}
        className={`glass fixed right-[4.75rem] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 z-[15] m-0 rounded-2xl border border-line px-3 py-2 transition-[opacity,transform] duration-150 motion-reduce:transition-none lg:hidden ${
          heroStartOn ? "pointer-events-none invisible translate-y-2 opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-semibold text-fg">{brewTitle}</div>
            <div className="truncate text-[12px] text-muted">
              {shown.coffeeG} g · {shown.waterG + (shown.bypassG ?? 0)} g · {shown.kettleC.toFixed(0)} °C ·{" "}
              {shown.timeLabel}
            </div>
          </div>
          {ratePending(pending) && (
            <button
              type="button"
              className="shrink-0 rounded-full border border-line px-3 py-2.5 text-[15px] font-semibold text-fg"
              onClick={() => openAfter("taste")}
            >
              ★ {t("after.rate")}
            </button>
          )}
          <button
            type="button"
            className="shrink-0 rounded-full bg-warm px-5 py-2.5 text-[15px] font-semibold text-on-warm"
            onClick={() => setTimerOpen(true)}
          >
            ▶ {t("timer.start")}
          </button>
        </div>
      </div>

      {sheet && (
        <BrewRecipeSheet
          draft={sheet}
          basedOn={sheet.forkedFrom}
          onClose={() => setSheet(null)}
          onSave={saveSheet}
          onDelete={mineItems.some((r) => r.id === sheet.id) ? deleteMine : undefined}
        />
      )}
    </>
  );
  const lgBrewerGrid = (
          <div className="grid grid-cols-3 gap-2">
            {lgMethods.map((m) => {
              const on = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-on={on || undefined}
                  aria-pressed={on}
                  onClick={() => pickMethod(m.id)}
                  className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 ${
                    on ? "bg-accent-soft text-fg ring-2 ring-accent ring-inset" : "bg-card2 text-muted"
                  }`}
                >
                  <BrewIcon id={m.id} className={`h-6 w-6 ${on ? "text-accent-ink" : "text-label"}`} />
                  <span className="w-full truncate text-center text-[11px] leading-tight font-semibold">{m.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-expanded={allMethods}
              onClick={() => setAllMethods((v) => !v)}
              className="flex h-16 items-center justify-center rounded-xl border border-dashed border-line px-1 text-center text-[12px] font-semibold text-accent-ink"
            >
              {allMethods ? t("brew.showFewer") : t("brew.moreSteps", { n: BREW_METHODS.length - LG_METHODS.length })}
            </button>
          </div>
  );
  const brewerHead = (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 px-1">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.brewer")}</h3>
          {methodInfo && (
            <Explain title={methodInfo.name}>
              <p>{defText(`methodBlurb.${methodInfo.id}` as MessageKey, t, methodInfo.blurb)}</p>
            </Explain>
          )}
        </div>
  );
  const recipeNav = (
    <>
            {recipeGroups.map(([key, title, list]) =>
              list.length === 0 && key !== "mine" ? null : (
                <div key={key}>
                  <div className="mb-1 px-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{title}</div>
                  <div className="space-y-1">
                    {list.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={item.on}
                        onClick={item.select}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left ${item.on ? "bg-accent-soft text-fg" : "bg-card2 text-label"}`}
                      >
                        <span className="min-w-0 truncate text-[14px] font-semibold">{item.suggested ? "★ " : ""}{item.name}</span>
                        <span className="shrink-0 text-[12px] text-muted">{item.gridMeta}</span>
                      </button>
                    ))}
                    {key === "mine" && (
                      <>
                        <button
                          type="button"
                          data-new-recipe
                          onClick={openBlankSheet}
                          className="flex min-h-10 w-full items-center justify-center rounded-xl border border-dashed border-line px-3 py-2 text-[13px] font-semibold text-accent-ink"
                        >
                          + {t("brew.newRecipe")}
                        </button>
                        <div className="grid grid-cols-2 gap-1">
                          <Button variant="secondary" size="sm" onClick={() => recipeFileRef.current?.click()}>
                            {t("common.import")}
                          </Button>
                          {(mineItems.length > 0 || coffees.length > 0 || journal.length > 0) && (
                            <Button variant="secondary" size="sm" onClick={() => downloadText("kaffe-brew-recipes.json", serializePack(mineItems, packExtras()))}>
                              {t("brew.exportAll")}
                            </Button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ),
            )}
    </>
  );

  if (lg) {
    const bars = pourBars(steps);
    const barTones = ["bg-accent-ink", "bg-accent", "bg-accent/40"];
    const tech = mine ? undefined : techniques.find((x) => x.id === shown.technique);
    const title = mine ? mine.name : (tech?.name ?? methodInfo?.name ?? method);
    const styleDesc = mine ? mine.flavor : tech?.flavor;
    const totalG = shown.waterG + (shown.bypassG ?? 0);
    const procName = usingBag ? processLabel(bag.process, t) : snap?.process ? processLabel(snap.process, t) : undefined;
    const lead = mine ? t("brew.mine") : shown.technique && shown.technique === recipe.suggestedTechnique ? t("brew.forYourCoffee") : undefined;
    const eyebrow = [lead, coffeeName, procName, styleLabel(style, t)].filter(Boolean).join(" · ");
    const summary = [methodInfo?.name, `${shown.coffeeG} g → ${totalG} g`, shown.timeLabel, styleDesc].filter(Boolean).join(" · ");
    const tempPct = Math.round(Math.max(8, Math.min(100, ((shown.kettleC - 60) / 40) * 100)));
    const keptCoffees = coffees.filter((c) => !c.archived);
    const week = weekStrip(journal, new Date());
    const loc = locale === "es" ? "es" : "en";
    const month = cap(new Date().toLocaleDateString(loc, { month: "long", year: "numeric" }));
    const cardHead = "text-[17px] font-semibold text-fg";
    return (
      <div className="w-full">
        <h2 className="sr-only">{t("brew.title")}</h2>
        {learning && <p className="mb-3 text-[12px] leading-relaxed text-muted">{t("brew.intro")}</p>}
        {/* The timer is a full-screen dialog: the dashboard under it is inert (keyboard and screen readers stay in the timer). */}
        <div inert={timerOpen} aria-hidden={timerOpen || undefined} className="grid min-h-[calc(100dvh-2.5rem)] min-w-0 grid-cols-[minmax(0,1fr)] items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div className="flex min-w-0 flex-col gap-4">
            <section
              ref={recipeRef}
              data-testid="brew-banner"
              className="flex scroll-mt-5 flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl bg-hero px-7 py-6 text-on-hero"
            >
              <div className="min-w-0 flex-[1_1_320px]">
                <div className="truncate text-[13px] font-semibold tracking-[0.04em] text-hero-muted uppercase">{eyebrow}</div>
                <h1 className="mt-1.5 truncate text-[32px] leading-tight font-bold tracking-tight">{title}</h1>
                <p className="mt-1.5 truncate text-[15px] text-hero-muted">{summary}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {styleSwitch(true)}
                <span className="text-hero-muted">{recipeExplain}</span>
                {actionBtns(true)}
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full bg-warm px-6 py-3 text-[16px] font-bold text-on-warm"
                  onClick={() => setTimerOpen(true)}
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                    <path d="M6 4l14 8-14 8z" />
                  </svg>
                  {t("timer.start")}
                </button>
              </div>
            </section>

            <div className="grid min-w-0 flex-1 grid-cols-12 grid-rows-[auto_minmax(0,1fr)] gap-4">
              <Card className="col-span-4 p-5">
                {brewerHead}
                {lgBrewerGrid}
              </Card>

              <Card className="col-span-5 p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className={cardHead}>{t("common.ratio")}</h3>
                  <span className="text-[13px] text-muted tabular-nums">
                    {shown.coffeeG} g : {shown.waterG} g{shown.bypassG ? ` + ${shown.bypassG} g` : ""}
                  </span>
                </div>
                <div className="my-2 text-[52px] leading-none font-bold tracking-tight tabular-nums">{shown.ratio}</div>
                {bars.length > 0 && (
                  <>
                    <div className="flex items-end gap-1.5">
                      {bars.map((b, i) => (
                        <div key={b.key} className="min-w-0" style={{ flex: `${b.deltaG} 1 0` }}>
                          <div className="mb-1 truncate text-[11px] text-muted tabular-nums">{Math.round(b.toG)} g</div>
                          <div className={`h-3 rounded-md ${barTones[i % barTones.length]}`} />
                        </div>
                      ))}
                    </div>
                    <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                      {bars.map((b, i) => (
                        <li key={b.key} className="flex items-center gap-1.5">
                          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${barTones[i % barTones.length]}`} />
                          {b.title}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card>

              <Card className="col-span-3 flex gap-3.5 p-5">
                <div data-testid="brew-stats" className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-semibold text-muted">{t("common.water")}</div>
                    <div className="text-[30px] leading-tight font-bold tracking-tight tabular-nums">{degrees(shown.kettleC)}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-muted">{t("common.grind")}</div>
                    <div className="text-[16px] font-semibold">{grindLabel(shown.grind, t)}</div>
                    {grindSetting && <div className="truncate text-[12px] text-muted">{grindSetting.label}</div>}
                  </div>
                </div>
                <div aria-hidden="true" className="flex w-[34px] shrink-0 items-end rounded-[17px] bg-card2 p-1">
                  <div className="w-full rounded-[13px] bg-warm" style={{ height: `${tempPct}%` }} />
                </div>
              </Card>

              <Card className="col-span-7 flex flex-col p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className={cardHead}>{t("brew.steps")}</h3>
                  <span className="text-[13px] text-muted">{t("brew.totalTime", { time: shown.timeLabel })}</span>
                </div>
                {recipeStatus}
                <div
                  id="recipe-panel"
                  className={`${swap ? "opacity-0" : "opacity-100"} mt-3 flex flex-col gap-2 transition-opacity duration-150 motion-reduce:transition-none`}
                >
                  {dialNotes}
                  {steps.map((step) => (
                    <div key={`${step.at}-${step.title}`} className="rounded-2xl bg-card2 px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-12 shrink-0 text-[13px] font-bold text-accent-ink">{step.at}</span>
                        <span className="min-w-0 flex-1 text-[14px] font-semibold text-fg">{step.title}</span>
                        {step.toG != null && <span className="shrink-0 text-[13px] text-muted tabular-nums">{Math.round(step.toG)} g</span>}
                        {step.note && <Info title={step.title}>{step.note}</Info>}
                      </div>
                      {step.detail && (
                        <p
                          title={step.detail}
                          className={`pl-[3.75rem] text-[12px] leading-relaxed text-muted ${learning ? "" : "line-clamp-2"}`}
                        >
                          {step.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2.5 pt-4">
                  <Button variant="secondary" size="sm" onClick={() => openAfter("taste")}>
                    ★ {t("after.rate")}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => openAfter("extract")}>
                    ◎ {t("after.measure")}
                  </Button>
                </div>
                {shareNoteEl}
              </Card>

              <div data-testid="brew-inputs" className="col-span-5 flex min-w-0">
                <Card className="h-full w-full min-w-0 p-5">{phasesEl}</Card>
              </div>
            </div>
            {warningsEl}
          </div>

          <aside className="grid min-w-0 grid-cols-3 items-start gap-4 xl:flex xl:flex-col xl:items-stretch">
            <Card className="p-5 xl:flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={cardHead}>{t("brew.recipes")}</h3>
                <span className="text-[13px] text-muted">{pages.length}</span>
              </div>
              <nav aria-label={t("common.recipe")} className="mt-3 max-h-[34rem] space-y-3 overflow-y-auto overscroll-contain">
                {recipeNav}
              </nav>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className={cardHead}>{t("coffees.tab")}</h3>
                <button
                  type="button"
                  aria-label={t("coffees.new")}
                  title={t("coffees.new")}
                  onClick={newCoffee}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-card2 text-[18px] text-label"
                >
                  +
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {keptCoffees.slice(0, 4).map((c) => {
                  const d = daysSinceRoast(c.bag.roastedOn);
                  const on = c.id === coffeeId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        pickCoffee(c);
                        if (roastTab === "profile") setRoastTab("coffees");
                      }}
                      className={`block w-full rounded-2xl px-3 py-2.5 text-left ${on ? "bg-accent-soft" : "bg-card2"}`}
                    >
                      <span className="block truncate text-[14px] font-semibold text-fg">{c.name}</span>
                      <span className="block truncate text-[12px] text-muted">{d != null ? t("brew.dayN", { n: d }) : t("coffees.noDate")}</span>
                    </button>
                  );
                })}
                <button type="button" onClick={() => setRoastTab("coffees")} className="px-1 text-[13px] font-semibold text-accent-ink">
                  {t("brew.openCoffees")}
                </button>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-[17px] font-bold tracking-tight text-fg">{month}</h3>
              <div className="mt-3 grid grid-cols-7 gap-1 text-center">
                {week.map((d) => (
                  <div key={d.key} className={`rounded-2xl py-2 text-[12px] ${d.today ? "bg-hero text-hero-muted" : "text-muted"}`}>
                    {d.date.toLocaleDateString(loc, { weekday: "short" })}
                    <div className={`mt-1 text-[15px] font-semibold ${d.today ? "text-on-hero" : "text-fg"}`}>{d.date.getDate()}</div>
                    <div aria-hidden="true" className={`h-2.5 text-[12px] leading-[10px] ${d.today ? "text-accent" : "text-accent-ink"}`}>
                      {"•".repeat(Math.min(d.count, 3))}
                    </div>
                    {d.count > 0 && <span className="sr-only">{d.count}</span>}
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[12px] text-muted">{t("brew.week.dots")}</div>
            </Card>
          </aside>
        </div>
        {overlays}
      </div>
    );
  }

  const phoneTech = mine ? undefined : techniques.find((x) => x.id === shown.technique);
  const phoneTitle = mine ? mine.name : (phoneTech?.name ?? methodInfo?.name ?? method);
  const phoneLead = mine ? t("brew.mine") : shown.technique && shown.technique === recipe.suggestedTechnique ? t("brew.forYourCoffee") : undefined;
  const phoneEyebrow = [phoneLead, methodInfo?.name].filter(Boolean).join(" · ");
  const phoneLine = [mine ? mine.flavor : phoneTech?.flavor, shown.timeLabel].filter(Boolean).join(" · ");
  const phoneTempPct = Math.round(Math.max(8, Math.min(100, ((shown.kettleC - 60) / 40) * 100)));
  const statLabel = "text-[12px] font-semibold text-muted";
  const statValue = "text-[28px] leading-tight font-bold tracking-tight tabular-nums";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 p-4 pb-44 lg:max-w-[1400px] lg:pb-4">
      {/* The timer is a full-screen dialog: the page under it is inert. */}
      <div inert={timerOpen} aria-hidden={timerOpen || undefined} className="space-y-3">
      <h2 className="sr-only">{t("brew.title")}</h2>
      {learning && <p className="text-[12px] leading-relaxed text-muted">{t("brew.intro")}</p>}

      <section data-testid="brew-banner" className="rounded-3xl bg-hero p-[18px] text-on-hero">
        <div className="truncate text-[11px] font-bold tracking-[0.05em] text-hero-muted uppercase">{phoneEyebrow}</div>
        <h1 className="mt-1 truncate text-[24px] leading-tight font-bold tracking-tight">{phoneTitle}</h1>
        {phoneLine && <p className="mt-1 truncate text-[14px] text-hero-muted">{phoneLine}</p>}
        <div className="mt-3.5 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 justify-start [&>div]:w-full [&>div>button]:flex-1 [&>div>button]:px-2">{styleSwitch(true)}</div>
          <button
            ref={setHeroStart}
            type="button"
            data-testid="brew-hero-start"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-warm px-5 text-[15px] font-bold text-on-warm"
            onClick={() => setTimerOpen(true)}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
              <path d="M6 4l14 8-14 8z" />
            </svg>
            {t("timer.start")}
          </button>
        </div>
        {ratePending(pending) && (
          <button type="button" className="mt-2 w-full rounded-full bg-white/15 py-2.5 text-[14px] font-semibold text-on-hero" onClick={() => openAfter("taste")}>
            ★ {t("after.rate")}
          </button>
        )}
      </section>

      <div data-testid="brew-stats" className="grid grid-cols-2 gap-3">
        <Card className="min-w-0 p-4">
          <div className={statLabel}>{t("common.ratio")}</div>
          <div className={statValue}>{shown.ratio}</div>
          <div className="truncate text-[12px] text-muted tabular-nums">
            {shown.coffeeG} g : {shown.waterG} g{shown.bypassG ? ` + ${shown.bypassG} g` : ""}
          </div>
        </Card>
        <Card className="min-w-0 p-4">
          <div className={statLabel}>{t("common.water")}</div>
          <div className={statValue}>{degrees(shown.kettleC)}</div>
          <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-card2">
            <div className="h-full rounded-full bg-warm" style={{ width: `${phoneTempPct}%` }} />
          </div>
        </Card>
        <Card className="min-w-0 p-4">
          <div className={statLabel}>{t("common.time")}</div>
          <div className={statValue}>{shown.timeLabel}</div>
          <div className="truncate text-[12px] text-muted">{t("share.steps", { n: steps.length })}</div>
        </Card>
        <Card className="min-w-0 p-4">
          <div className={statLabel}>{t("common.grind")}</div>
          <div className="mt-1 line-clamp-2 text-[18px] leading-tight font-bold">{grindLabel(shown.grind, t)}</div>
          {grindSetting && <div className="mt-1 truncate text-[12px] text-muted">{grindSetting.label}</div>}
        </Card>
      </div>

      <div className="space-y-3 lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-4 lg:space-y-0">
      <div data-testid="brew-inputs" className="min-w-0 space-y-3 lg:space-y-4">
      <section>
        <div className="mb-2 flex flex-wrap items-center gap-x-2 px-1">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.brewer")}</h3>
          {methodInfo && (
            <Explain title={methodInfo.name}>
              <p>{defText(`methodBlurb.${methodInfo.id}` as MessageKey, t, methodInfo.blurb)}</p>
            </Explain>
          )}
        </div>
        <Carousel selected={method} peekKey={PEEK_KEY} label={t("brew.brewerMore")} gridClass="sm:flex sm:flex-wrap sm:overflow-visible sm:px-0">
          {BREW_METHODS.map((m) => {
            const on = method === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-on={on || undefined}
                aria-pressed={on}
                onClick={() => pickMethod(m.id)}
                className={`flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2.5 sm:w-20 sm:gap-1 sm:px-1 sm:py-2 ${
                  on ? "bg-card2 text-fg ring-1 ring-accent ring-inset" : "bg-card text-muted"
                }`}
              >
                <BrewIcon id={m.id} className={`h-8 w-8 ${on ? "text-accent-ink" : "text-label"}`} />
                <span className="text-center text-[11px] font-semibold leading-tight">{m.name}</span>
              </button>
            );
          })}
        </Carousel>
      </section>

      {phasesEl}
      </div>

      <div className="min-w-0 space-y-3 lg:sticky lg:top-[5.25rem] lg:max-h-[calc(100dvh-6.25rem)] lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pb-1">
      <section ref={recipeRef} className="scroll-mt-28">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 lg:mb-3 lg:flex-nowrap">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted max-[359px]:sr-only">{t("common.recipe")}</h3>
          {recipeExplain}
          <div className="ml-auto">{actionBtns(false)}</div>
        </div>
        <div>
        <div className="min-w-0">
        {chipsOn && (
          <div className="relative mb-1 flex items-center gap-1 lg:mb-3">
          {(md ? <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{tablistEl}{chipsCut && <button ref={gridBtn} type="button" aria-expanded={gridOpen} aria-controls="recipe-grid" onClick={() => (gridOpen ? closeGrid() : openGrid())} className={SEE_ALL_CLS}>{t("brew.seeAllN", { n: pages.length })}</button>}</div> : <Carousel
            selected={selKey}
            peekKey={RECIPE_PEEK_KEY}
            label={t("brew.brewerMore")}
            arrowClass="flex md:hidden" reserve
            gridClass="sm:overflow-x-auto sm:pb-1"
            className={`min-w-0 flex-1 transition-opacity duration-150 motion-reduce:transition-none ${gridOpen ? "pointer-events-none opacity-60" : ""}`}
            inert={gridOpen}
          >
            {tablistEl}
          </Carousel>)}
          {!md && <button
            ref={gridBtn}
            type="button"
            aria-expanded={gridOpen}
            aria-controls="recipe-grid"
            aria-label={t("brew.seeAll")}
            onClick={() => (gridOpen ? closeGrid() : openGrid())}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${gridOpen ? "bg-accent text-on-accent" : "bg-card2 text-fg"}`}
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
              <rect x="1.5" y="1.5" width="5" height="5" rx="1" />
              <rect x="9.5" y="1.5" width="5" height="5" rx="1" />
              <rect x="1.5" y="9.5" width="5" height="5" rx="1" />
              <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
            </svg>
          </button>}
          {gridMounted && (
            <div
              ref={gridPanel}
              id="recipe-grid"
              role="group"
              aria-label={t("brew.seeAll")}
              aria-hidden={!gridOpen}
              inert={!gridOpen}
              style={gridMax ? { maxHeight: gridMax } : undefined}
              className={`absolute inset-x-0 top-full z-[31] mt-1 overflow-y-auto overscroll-contain rounded-2xl bg-card2 p-3 shadow-2xl ring-1 ring-line transition-[opacity,transform] duration-[180ms] motion-reduce:transition-none ${
                gridOpen ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-2 scale-[.98] opacity-0"
              }`}
            >
              {recipeGroups.map(([key, title, list]) =>
                list.length === 0 && key !== "mine" ? null : (
                  <div key={key} className="mb-3 last:mb-0">
                    <div className="mb-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
                    <div className="grid grid-cols-2 gap-2 min-[375px]:grid-cols-3 lg:grid-cols-4">
                      {list.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          data-recipe-card
                          aria-current={item.on ? "true" : undefined}
                          onClick={() => pickFromGrid(pages.indexOf(item))}
                          className={`relative flex min-h-16 flex-col gap-0.5 rounded-xl p-2.5 text-left ${
                            item.on ? "bg-card text-fg ring-2 ring-accent ring-inset" : "bg-card text-label"
                          }`}
                        >
                          {item.suggested && <span aria-hidden="true" className="absolute top-2 right-2 h-2 w-2 rounded-full bg-orange" />}
                          <span className="line-clamp-2 pr-3 text-[13px] leading-tight font-semibold">{item.name}</span>
                          <span className="truncate text-[11px] text-muted">{item.gridMeta}</span>
                        </button>
                      ))}
                      {key === "mine" && (
                        <button
                          type="button"
                          data-new-recipe
                          onClick={() => {
                            closeGrid(false);
                            openBlankSheet();
                          }}
                          className="flex min-h-16 items-center justify-center rounded-xl border border-dashed border-line p-2.5 text-center text-[13px] font-semibold text-accent-ink"
                        >
                          + {t("brew.newRecipe")}
                        </button>
                      )}
                    </div>
                    {key === "mine" && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button variant="secondary" size="sm" onClick={() => recipeFileRef.current?.click()}>
                          {t("common.import")}
                        </Button>
                        {(mineItems.length > 0 || coffees.length > 0 || journal.length > 0) && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => downloadText("kaffe-brew-recipes.json", serializePack(mineItems, packExtras()))}
                          >
                            {t("brew.exportAll")}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          )}
          </div>
        )}
        {recipeStatus}
        <div
          inert={gridOpen}
          className={`${swap ? "opacity-0" : gridOpen ? "opacity-60" : "opacity-100"} transition-opacity duration-150 motion-reduce:transition-none`}
        >
        <div role={chipsOn ? "tabpanel" : undefined} id="recipe-panel" aria-labelledby={chipsOn ? tabDomId(activeIdx) : undefined}>
            <>
        {dialNotes}
        {/* One card: the numbers, then the steps under a hairline, then what to do after the cup. */}
        <Card className="divide-y divide-line">
          <div className="flex items-baseline justify-between gap-2 px-4 pt-3.5 pb-2.5">
            <h3 className="text-[15px] font-semibold text-fg">{t("brew.steps")}</h3>
            <span className="text-[12px] font-semibold text-accent-ink">{t("brew.totalTime", { time: shown.timeLabel })}</span>
          </div>
          <div className="divide-y divide-line">
            {(stepsOpen ? steps : steps.slice(0, 5)).map((step) => {
              const k = `${step.at}-${step.title}`;
              const open = learning || openStep === k;
              const row = (
                <>
                  <span className="w-11 shrink-0 text-[12px] font-semibold text-accent-ink lg:w-14">{step.at}</span>
                  <span className={`min-w-0 flex-1 text-[14px] text-fg ${open ? "" : "truncate"}`}>{step.title}</span>
                </>
              );
              return step.detail ? (
                <div key={k}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenStep(openStep === k ? null : k)}
                    className="flex min-h-10 w-full items-center gap-2 px-4 py-2 text-left"
                  >
                    {row}
                    <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m6 3 5 5-5 5" />
                    </svg>
                  </button>
                  {open && (
                    <p className="px-4 pb-2.5 pl-[3.75rem] text-[12px] lg:pl-[5rem] leading-relaxed text-muted">
                      {step.detail}
                      {step.note && <> <Info title={step.title}>{step.note}</Info></>}
                    </p>
                  )}
                </div>
              ) : (
                <div key={k} className="flex min-h-10 items-center gap-2 px-4 py-2">
                  {row}
                </div>
              );
            })}
            {steps.length > 5 && (
              <button
                type="button"
                aria-expanded={stepsOpen}
                onClick={() => setStepsOpen((v) => !v)}
                className="flex min-h-11 w-full items-center px-4 text-left text-[13px] font-semibold text-accent-ink"
              >
                {stepsOpen ? t("brew.showFewer") : t("brew.moreSteps", { n: steps.length - 5 })}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            <Button variant="secondary" size="sm" onClick={() => openAfter("taste")}>
              ★ {t("after.rate")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openAfter("extract")}>
              ◎ {t("after.measure")}
            </Button>
          </div>
        </Card>
        {shareNoteEl}
            </>
        </div>
        </div>
        </div>
        </div>
      </section>

      {warningsEl}

      </div>
      </div>
      </div>

      {overlays}
    </div>
  );
}

/**
 * The card for a technique. The standard (Everyday) technique always takes the coffee's own numbers, also when the
 * switch is on Tuned; the switch itself is only changed by the user.
 */
function cardFor(input: Parameters<typeof recommendBrew>[0], technique: string | undefined, mode: TechniqueMode) {
  const card = recommendBrew({ ...input, technique, techniqueMode: mode });
  const eid = everydayTechniqueId(input.method);
  if (mode !== "tuned" || !eid || card.technique !== eid) return card;
  return { ...recommendBrew({ ...input, technique: eid, techniqueMode: "everyday" }), suggestedTechnique: card.suggestedTechnique };
}

function IconBtn({ label, onClick, disabled, danger, hero, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; hero?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-7 items-center justify-center rounded-full disabled:text-muted min-[360px]:w-8 ${danger ? "text-orange" : hero ? "text-on-hero hover:bg-white/10" : "text-accent-ink"}`}
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

function resolveSnap(
  attach: BrewAttach,
  studioSnap: BrewRoastSnapshot,
  library: SavedProfile[],
): BrewRoastSnapshot | null {
  if (attach.kind === "none") return null;
  if (attach.kind === "generate") return studioSnap;
  if (attach.kind === "kpro") return attach.snapshot;
  const item = library.find((p) => p.id === attach.id);
  if (!item) return null;
  return { ...snapshotFromIntent(item.intent, item.curveName), roastedOn: item.roastedOn };
}

function parseAttach(value: string, current: BrewAttach): BrewAttach {
  if (value === "generate") return { kind: "generate" };
  if (value === "none") return { kind: "none" };
  if (value === "kpro" && current.kind === "kpro") return current;
  return { kind: "library", id: value };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
