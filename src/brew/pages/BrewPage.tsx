import { seeOtherTabs, useOtherTabs } from "../../shared/hooks/useOtherTabs";
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AllBrewersGrid, BrewerCard } from "../components/BrewerStrip";
import { CupDots, DialInDetail, useNextShort } from "../components/DialInJournal";
import { scaleConnected, useScale } from "../hooks/useScale";
import { ScrollFade } from "../../shared/components/ScrollFade";
import { loadRecentBrewers, saveRecentBrewers, stripBrewers, withRecentBrewer } from "../lib/recentBrewers";
import { applyEdits } from "../../shared/lib/applyEdits";
import { KITCHEN_EVENT } from "../../shared/lib/kitchen";
import BrewRecipeSheet from "../components/BrewRecipeSheet";
import { cupLot, offerSaveCoffee } from "../lib/afterSave";
import { AfterBrewSheet } from "../components/AfterBrewSheet";
import { BrewTimer } from "../components/BrewTimer";
import { ScaleButton } from "../components/ScalePanels";
import { weekStrip } from "../lib/dashboard";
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
  offsetOf,
  offsetsFor,
  newCoffeeId,
  removeCoffee,
  roastedAtFor,
  setCoffeeArchived,
  upsertCoffee,
  type Coffee,
} from "../lib/coffees";
import { biasedSetting, coffeeCalibration, nextDial, sameBand } from "../lib/dialIn";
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
import { nextTab } from "../../shared/lib/tabs";
import { Carousel } from "../../shared/components/Carousel";
import { Short } from "../../shared/components/Short";
import { Info } from "../../shared/components/Info";
import { Explain } from "../../shared/components/Explain";
import { Sheet } from "../../shared/components/Sheet";
import { useLearningMode } from "../../shared/hooks/useLearningMode";
import { clock, degrees } from "../lib/phaseSummary";
import {
  BREW_METHODS,
  METHOD_NAME,
  bagBrewFields,
  defaultDays,
  defaultMethod,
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
  newRecipeId,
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
import { GrindSettingControl } from "../components/GrindSettingControl";
import { localClicks } from "../components/grindText";
import {
  grindNoteWithSetting,
  grinderById,
  grinderFitsMethod,
  adoptCoffeeOffset,
  loadCorrection,
  type Correction,
  nudgeCorrection,
  loadKitchenGrinder,
  saveCorrection,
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

const RECIPE_PEEK_KEY = "kaffe.brew.peekedRecipes";

// The water sheet is rarely opened; keep it out of the first load.
const WaterTool = lazy(() => import("../components/WaterTool"));

const CHIP_CLS = "flex h-9 max-w-[18ch] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold lg:max-w-[26ch]";
const SEE_ALL_CLS = "flex h-9 shrink-0 items-center rounded-full bg-card2 px-3.5 text-[13px] font-semibold text-fg";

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
  const [correction, setCorrection] = useState(() => loadCorrection(loadKitchenGrinder()));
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
  // My coffees is a sheet now, no longer a tab of the coffee: asking for "coffees" (Roast's "Open") opens that sheet
  // over the bag.
  const roastTab = source === "coffees" ? "bag" : source;
  const setRoastTab = setSource;
  useEffect(() => {
    if (source !== "coffees") return;
    setSource("bag");
    setCoffeesOpen(true);
  }, [source, setSource]);
  const [grindOffKey, setGrindOffKey] = useState<string>();
  const [ratioOffKey, setRatioOffKey] = useState<string>();
  // "Brew this again": the setting that brew really used, shown as it was, without touching the saved correction.
  const [pinned, setPinned] = useState<{ value: number; method: BrewMethod; grinderId?: string; doseG: number }>();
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
  const lg = useMediaQuery("(min-width: 1024px)");
  // lg+ and at least 720 px tall: the page fits the window and the long cards scroll inside themselves.
  const tall = useMediaQuery("(min-height: 720px)");
  const fit = lg && tall;
  const [recentBrewers, setRecentBrewers] = useState(loadRecentBrewers);
  const [cupOpen, setCupOpen] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [coffeeOpen, setCoffeeOpen] = useState(false);
  const [coffeesOpen, setCoffeesOpen] = useState(false);
  const [dialOpen, setDialOpen] = useState(false);
  const [brewerOpen, setBrewerOpen] = useState(false);
  const [grindOpen, setGrindOpen] = useState(false);
  // What "Use {n}" replaced, offered back until the view is left.
  const [undo, setUndo] = useState<{ grinderId: string; correction: Correction }>();
  useEffect(() => setUndo(undefined), [grindOpen, kitchenOpen, coffeeId, grinderId]);
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);
  const scaleOn = scaleConnected(useScale());
  const nextShort = useNextShort();
  const [recipesOpen, setRecipesOpen] = useState(false);
  // The ⋯ menu's "Kitchen setup".
  useEffect(() => {
    const open = () => setKitchenOpen(true);
    window.addEventListener(KITCHEN_EVENT, open);
    return () => window.removeEventListener(KITCHEN_EVENT, open);
  }, []);
  const md = useMediaQuery("(min-width: 768px)");
  const touch = useMediaQuery("(pointer: coarse)");
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [packNote, setPackNote] = useState<string | null>(null);
  const activeCoffee = coffees.find((c) => c.id === coffeeId);

  // Another tab saved or merged: take its lists, so the next save here keeps what it stored.
  /** Recipes another tab deleted: an open sheet must not bring one back by saving it. */
  const goneMine = useRef(new Set<string>());
  useOtherTabs("kaffe.brew.mine.v1", () => {
    const next = loadMine();
    for (const r of mineItems) if (!next.some((n) => n.id === r.id)) goneMine.current.add(r.id);
    setMineItems(next);
  });
  useOtherTabs("kaffe.coffees.v1", () => {
    const next = loadCoffees();
    setCoffees(next);
    if (sheetCoffee.current) sheetCoffee.current = next.find((c) => c.id === sheetCoffee.current?.id);
    if (!activeCoffee) return;
    const now = next.find((c) => c.id === activeCoffee.id);
    if (!now) {
      setCoffeeId(undefined);
      setEditingCoffee(false);
    } else if (JSON.stringify(now.bag) !== JSON.stringify(activeCoffee.bag)) {
      // The bag on screen is saved back with the coffee, so it has to be the newer one.
      setBag(now.bag);
    }
  });
  useOtherTabs("kaffe.journal.v1", () => setJournal(loadJournal()));
  useOtherTabs("kaffe.taste.v1", () => setTastes(loadTastes()));

  const attachKey = attachKeyOf(attach);
  // What the reset below reads of the roast. The Library changing around it (a rename, another tab's save) must not
  // throw away the dose, ratio or recipe chosen here.
  const attached = resolveSnap(attach, studioSnap, library);
  const attachedSig = JSON.stringify([attached?.brew, attached?.roastedOn, attached?.drinkPlan, attached?.roastStyle]);
  useEffect(() => {
    const next = resolveSnap(attach, studioSnap, library);
    setMethod(defaultMethod(next?.brew ?? "filter"));
    setDaysTyped(daysSinceRoast(next?.roastedOn) ?? defaultDays(next?.drinkPlan ?? "rest"));
    setLooseStyle(next?.roastStyle ?? "light");
    setDose(undefined);
    setRatio(undefined);
    setTechnique(undefined);
    setMineId(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachKey, attach, attachedSig]);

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
    // Asked from elsewhere ("Open My coffees"): the My coffees sheet.
    setCoffeesOpen(true);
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
    setCorrection(activeCoffee && usingBag ? coffeeCorrection(activeCoffee, next) : loadCorrection(next));
    setPinned(undefined);
  }

  function setGrindCorrection(next: Correction) {
    setCorrection(next);
    saveCorrection(grinderId, next);
    setPinned(undefined);
    setUndo(undefined);
  }

  function patchCorrection(dir: -1 | 1) {
    if (!baseGrind) return;
    setGrindCorrection(nudgeCorrection(baseGrind, correction, dir));
  }

  function takeKaffeNumber() {
    if (!grinderId) return;
    setGrindCorrection({ d: 0 });
    setUndo({ grinderId, correction });
  }

  const baseGrind = resolveGrindSetting(grinderId, method, shown.grind, {
    coffeeG: shown.coffeeG,
    cardDoseG: shown.cardDoseG,
    nudgeT: shown.grindNudgeT,
    correction,
  });
  const autoBias = calibHere?.grindBias != null && baseGrind && grindOffKey !== dialKey ? calibHere.grindBias : undefined;
  const again =
    pinned && pinned.method === method && pinned.grinderId === grinderId && Math.abs(shown.coffeeG - pinned.doseG) < 0.5
      ? pinned.value
      : undefined;
  const moved = again ?? (autoBias != null && baseGrind ? biasedSetting(baseGrind, autoBias) : undefined);
  const grindSetting = moved != null && baseGrind ? withSettingAt(baseGrind, moved) : baseGrind;
  const grindShown = localClicks(grindNoteWithSetting(shown.grindNote, grindSetting), locale);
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
  // The big number differs from "Your setting" only by a lesson from tasted cups, or by "Brew this again".
  const yours = baseGrind ? formatSetting(baseGrind.at, baseGrind.grinder.kind, baseGrind.grinder) : undefined;
  const moveLine = (() => {
    if (!baseGrind || settingValue == null || settingValue === yours) return undefined;
    if (again != null) return { line: t("grinders.thatBrew", { n: settingValue }), tile: t("grinders.tileThatBrew", { n: yours! }) };
    const cup = calibHere?.from.taste?.balance;
    if (cup === "sour") return { line: t("grinders.lessonSour", { n: settingValue }), tile: t("grinders.tileSour", { n: yours! }) };
    if (cup === "bitter") return { line: t("grinders.lessonBitter", { n: settingValue }), tile: t("grinders.tileBitter", { n: yours! }) };
    return { line: t("grinders.lessonCups", { n: settingValue }), tile: t("grinders.tileCups", { n: yours! }) };
  })();
  const kaffeValue = baseGrind ? formatSetting(baseGrind.kaffe, baseGrind.grinder.kind, baseGrind.grinder) : undefined;
  const tileNote = moveLine?.tile ?? (yours !== kaffeValue ? t("grinders.tileYours", { n: kaffeValue! }) : undefined);
  const restoreSetting =
    undo && undo.grinderId === grinderId && baseGrind && !correction.d
      ? resolveGrindSetting(grinderId, method, shown.grind, {
          coffeeG: shown.coffeeG,
          cardDoseG: shown.cardDoseG,
          nudgeT: shown.grindNudgeT,
          correction: undo.correction,
        })
      : undefined;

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

  function pickMethod(id: BrewMethod, fromAll = false) {
    if (fromAll) {
      const next = withRecentBrewer(recentBrewers, id, method);
      setRecentBrewers(next);
      saveRecentBrewers(next);
    }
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

  async function saveSheet(draft: UserBrewRecipe) {
    const stored = loadMine().find((r) => r.id === draft.id);
    // `sheet` is the recipe as it was when the form opened.
    let next = sheet && stored ? applyEdits(sheet, draft, stored) : draft;
    if (goneMine.current.has(next.id) && !stored) {
      if (!window.confirm(t("tabs.deletedElsewhere"))) return;
      await seeOtherTabs();
      next = { ...next, id: newRecipeId() };
    }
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
  /** The mill's correction with coffee `c` in use; `c` may still carry an offset saved up to 1.9. */
  function coffeeCorrection(c: Coffee, id: string | undefined): Correction {
    const otherStoresZero = coffees.some((o) => o.id !== c.id && offsetOf(o.last, id) === 0);
    return adoptCoffeeOffset(id, offsetOf(c.last, id), otherStoresZero);
  }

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
    setCorrection(coffeeCorrection(c, l.grinderId));
    setPinned(undefined);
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
    setCorrection(coffeeCorrection(c, entry.grinderId));
    setPinned(undefined);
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
      if (entry.setting != null) {
        setPinned({ value: entry.setting, method: entry.method, grinderId: entry.grinderId, doseG: entry.doseG });
      }
    }
    // The saved coffee stays in use; close the sheet it came from and bring the updated recipe into view.
    if (roastTab === "profile") setRoastTab("bag");
    setCoffeesOpen(false);
    setDialOpen(false);
    setGrindOpen(false);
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
    setCoffeesOpen(false);
    setCoffeeOpen(true);
  }

  function editCoffee(c: Coffee) {
    pickCoffee(c);
    setEditingCoffee(true);
    setRoastTab("bag");
    setCoffeesOpen(false);
    setCoffeeOpen(true);
  }

  function toggleArchive(c: Coffee) {
    setCoffees(setCoffeeArchived(c.id, !c.archived, coffees));
    if (c.id === coffeeId && !c.archived) setCoffeeId(undefined);
  }

  async function deleteCoffee(c: Coffee) {
    if (!window.confirm(t("coffees.confirmDelete"))) return;
    // Another tab may have saved while the question was on screen: remove from what is stored now.
    await seeOtherTabs();
    setCoffees(removeCoffee(c.id));
    setJournal(removeJournalForLot(lotOf(c.id)));
    setCoffeeId((now) => (now === c.id ? undefined : now));
  }

  /** `of` is the saved coffee being brewed: an offset it carries from 1.9 stays with it. */
  function lastUsed(of?: Coffee): Coffee["last"] {
    return {
      method,
      mineId: mine?.id,
      technique: mine ? undefined : shown.technique,
      grinderId,
      ...offsetsFor(of?.last, grinderId),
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
    setRoastTab("bag");
    showCoffees();
  }
  /** The My coffees sheet (from the Coffee card, the coffee sheet's link, or a saved coffee's "Saved as"). */
  function showCoffees() {
    setCoffeeOpen(false);
    setCoffeesOpen(true);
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
    if (activeCoffee && usingBag) setCoffees(upsertCoffee({ ...activeCoffee, last: lastUsed(activeCoffee) }, coffees));
  }

  const lastCup = activeCoffee && usingBag && !editingCoffee ? lastTasteFor(lotOf(activeCoffee.id), tastes) : undefined;
  const lastTips = lastCup
    ? tasteTips(lastCup.balance, lastCup.strength, { grind: shown.grind, ratioN: shown.ratioN, method, setting: grindSetting })
    : [];

  const brewTitle = `${methodInfo?.name ?? method}${
    mine ? ` · ${mine.name}` : shown.technique ? ` · ${techniques.find((x) => x.id === shown.technique)?.name ?? ""}` : ""
  }`;

  /**
   * The brew the timer is running, as it was when it opened: a recipe or coffee changed or deleted in another tab
   * does not move the steps under a running clock, and what is recorded is what was brewed.
   */
  const timerBrew = useRef<ReturnType<typeof brewForTimer> | null>(null);
  function brewForTimer() {
    return {
      entry: journalEntry(),
      coffeeId: activeCoffee && usingBag ? activeCoffee.id : undefined,
      last: lastUsed(activeCoffee && usingBag ? activeCoffee : undefined),
      props: {
        method,
        title: brewTitle,
        subtitle: `${shown.coffeeG} g · ${shown.waterG + (shown.bypassG ?? 0)} g · ${shown.kettleC.toFixed(0)} °C · ${grindLabel(shown.grind, t)}${
          grindSetting ? ` · ${localClicks(grindSetting.label, locale)}` : ""
        }`,
        about: aboutRecipe,
        steps,
        totalS: shown.timeS,
        doseG: shown.coffeeG,
        waterG: shown.waterG + (shown.bypassG ?? 0),
      },
    };
  }
  if (!timerOpen) timerBrew.current = null;
  else timerBrew.current ??= brewForTimer();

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


  // ---- Your coffee: the tabs, then the content of the active tab (a bag also splits into two columns on wide screens) ----
  const coffeeTabs = (cls: string) => (
    <div className={`flex rounded-lg bg-card2 p-0.5 ${cls}`}>
      {(
        [
          ["bag", t("brew.thisBag")],
          ["profile", t("brew.profile")],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={roastTab === id}
          className={`min-h-8 flex-1 rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap ${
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
  );
  const profileBody = (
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
              {snap.level != null ? ` L${snap.level.toFixed(1)}` : ""} · {cap(snap.drinkPlan)} · {cap(snap.brew)}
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
            <span className="text-[15px] text-fg">{snap.flavors.map((id) => flavorLabel(id, t)).join(" · ")}</span>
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
  );
  const coffeesBody = (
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
  );
  const bagTop = (twoCols: boolean) => (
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
              onClick={() => setEditingCoffee(false)}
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
        <Row label={t("brew.roast")} stacked={twoCols}>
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
          <Select value={bag.process} onChange={(id) => patchBag({ process: id as BrewBag["process"] })}>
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
    </>
  );
  const iWantEl = (
    <div className="mt-3">
      <div className="mb-1 flex items-center justify-between px-1">
        <h4 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.iWant")}</h4>
        <span className="rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted">{bag.flavors.length}/2</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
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
                  {rec === "recommended" ? t("common.recommended") : rec === "avoid" ? t("common.notRecommended") : t("common.neutral")}
                </Pill>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
  const lastCupEl = lastCup && (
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
  );
  const daysEl = (twoCols: boolean) => (
    <>
      <Card className="mt-2">
        <Row label={t("brew.days")} last inline={!twoCols} stacked={twoCols}>
          <RoastDateField days={days} onChange={setDays} />
        </Row>
      </Card>
      {restShown.restWarn && (
        <div className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
          <Short text={restShown.restWarn} />
        </div>
      )}
    </>
  );
  // One Save block for a bag and a profile, last in the card: name it, then save.
  const saveEl = (
    <>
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
              onOpen: showCoffees,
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
    </>
  );
  const coffeeContent = (twoCols: boolean) =>
    roastTab === "profile" ? (
      <>
        {profileBody}
        {lastCupEl}
        {daysEl(false)}
        {saveEl}
      </>
    ) : twoCols ? (
      <div className="grid grid-cols-2 items-start gap-4">
        <div className="min-w-0">
          {bagTop(true)}
          {daysEl(true)}
        </div>
        <div className="min-w-0 [&>*:first-child]:mt-0">
          {iWantEl}
          {lastCupEl}
          {saveEl}
        </div>
      </div>
    ) : (
      <>
        {bagTop(false)}
        {iWantEl}
        {lastCupEl}
        {daysEl(false)}
        {saveEl}
      </>
    );
  const coffeeExplainBody = (
    <>
      {roastTab === "bag" && <p className="mb-2">{t("brew.bagHelp")}</p>}
      <p>{restShown.restLabel}</p>
    </>
  );

  // ---- Cup, Water and Grind: the rows live on the card that shows what they change (and in the phone sheets) ----
  const cardHead = "text-[17px] font-semibold text-fg";
  const locked = Boolean(mine);
  const lockIcon = locked ? (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  ) : null;
  const lockInfo = locked ? (
    <>
      {lockIcon}
      <Info title={t("brew.cup")}>
        <p>{t("brew.cupLocked")}</p>
      </Info>
    </>
  ) : null;
  const numCls = "w-20 bg-transparent text-right text-[15px] text-fg outline-none disabled:text-muted";
  const cupRows = (
    <>
      <Row dense label={t("brew.dose")} inline>
        <span className="flex items-center justify-end gap-1.5">
          {lockIcon}
          <DraftNumber
            key={`${method}-dose`}
            value={mine ? shown.coffeeG : (dose ?? recipe.coffeeG)}
            disabled={locked}
            step={0.5}
            onChange={setDose}
            onEmpty={() => setDose(undefined)}
            className={numCls}
          />
        </span>
      </Row>
      <Row dense label={t("brew.ratio")} inline>
        <span className="flex items-center justify-end gap-1.5">
          {lockIcon}
          <DraftNumber
            key={`${method}-ratio`}
            value={mine ? shown.ratioN : (ratio ?? recipe.ratioN)}
            disabled={locked}
            step={method === "espresso" ? 0.1 : 0.5}
            onChange={(v) => {
              setRatioOffKey(dialKey);
              setRatio(v);
            }}
            onEmpty={() => {
              setRatioOffKey(dialKey);
              setRatio(undefined);
            }}
            className={numCls}
          />
        </span>
      </Row>
      <Row
        dense
        label={t("brew.inCup")}
        inline
        hint={
          cupTarget != null && !locked ? (
            <Info title={t("brew.inCup")}>
              <p>{t("brew.cupScaled", { cup: cupTarget, coffee: shown.coffeeG, ratio: shown.ratio })}</p>
            </Info>
          ) : undefined
        }
      >
        <span className="flex items-center justify-end gap-1.5">
          {lockIcon}
          <DraftNumber
            key={`${method}-cup`}
            value={cupTarget ?? Math.round(drinkG(method, shown.coffeeG, shown.ratioN))}
            disabled={locked}
            step={5}
            onChange={(n) => setCupTarget(Math.max(10, Math.min(1500, n)))}
            onEmpty={() => setCupTarget(undefined)}
            className={numCls}
          />
          <span className="text-[12px] text-muted">g</span>
        </span>
      </Row>
      <Row
        dense
        label={t("brew.brewerSize")}
        inline
        last={!(hasCapacity(method) && brewerChoice.kind === "custom")}
        hint={
          hasCapacity(method) ? (
            <Info title={t("brew.brewerSize")}>
              <p>{t("brew.brewerHelp")}</p>
            </Info>
          ) : (
            <Info title={t("brew.brewerSize")}>
              <p>{t("brew.brewerNoLimit")}</p>
            </Info>
          )
        }
      >
        {hasCapacity(method) ? (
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
            className="max-w-full appearance-none bg-transparent text-right text-[15px] font-medium text-accent-ink outline-none"
          >
            {BREWER_SIZES[method]?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.ml} ml
              </option>
            ))}
            <option value="custom">{t("brew.brewerCustom")}</option>
            <option value="none">{t("brew.brewerNone")}</option>
          </select>
        ) : (
          <span className="text-[15px] text-muted">
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t("brew.brewerNoLimit")}</span>
          </span>
        )}
      </Row>
      {hasCapacity(method) && brewerChoice.kind === "custom" && (
        <Row dense label={t("brew.brewerMl")} last inline>
          <span className="flex items-baseline gap-1">
            <DraftNumber
              key={`${method}-brewer-ml`}
              value={brewerChoice.ml ?? 500}
              step={50}
              onChange={(n) => setBrewerChoice({ kind: "custom", ml: clampCustomMl(n) })}
              onEmpty={() => setBrewerChoice({ kind: "custom", ml: 500 })}
              className="w-20 bg-transparent text-right text-[15px] text-fg outline-none"
            />
            <span className="text-[12px] text-muted">
              ml ({CUSTOM_MIN_ML}–{CUSTOM_MAX_ML})
            </span>
          </span>
        </Row>
      )}
    </>
  );
  const topUpLine =
    shown.capacity?.concentrated && shown.bypassG != null ? (
      <Short text={t("brew.brewerNote", { brew: shown.waterG, top: shown.bypassG })} />
    ) : null;
  const waterBtn = (last: boolean) => (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => (isRecipe(waterChoice.pick) ? setWaterOpen(true) : setWaterPickOpen(true))}
      className={`flex min-h-9 w-full items-center gap-3 px-4 py-2 text-left ${last ? "" : "border-b border-line"}`}
    >
      <svg viewBox="0 0 24 24" className="hidden h-5 w-5 shrink-0 text-accent-ink max-lg:block xl:block" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />
      </svg>
      <span className="shrink-0 text-[15px] text-fg">{t("brew.waterProfile")}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[15px] text-accent-ink">{t(waterLabelKey(waterChoice.pick) as MessageKey)}</span>
      <span className="text-muted" aria-hidden="true">▸</span>
    </button>
  );
  const altitudeRow = (last: boolean) => (
    <Row
      dense
      inline
      last={last}
      label={t("studio.altitude")}
      hint={
        <Info title={t("studio.altitude")}>
          <p>{t("brew.altHint")}</p>
          {shown.boilC != null && <p className="mt-1">{t("brew.boilsAt", { c: shown.boilC.toFixed(1) })}</p>}
          <p className="mt-1">
            <WhyLink target={{ topic: "brew", section: "altitude" }} />
          </p>
        </Info>
      }
    >
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={4500}
        step={50}
        placeholder="—"
        value={kitchenM ?? ""}
        onChange={(e) => patchKitchen(e.target.value)}
        className="w-20 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
      />
    </Row>
  );
  const boilWarn = shown.cappedByBoil ? (
    <div className="mt-2 text-[12px] leading-relaxed text-orange">
      <Short text={t("brew.warnCapped", { wanted: shown.wantedC.toFixed(0) })} />
    </div>
  ) : (
    shown.boilC != null &&
    shown.boilC < 92 &&
    method !== "espresso" &&
    method !== "coldbrew" && (
      <div className="mt-2 text-[12px] leading-relaxed text-orange">
        <Short text={t("brew.warnSca", { boil: shown.boilC.toFixed(1) })} />
      </div>
    )
  );
  const grinderRow = (last: boolean) => (
    <Row dense inline label={t("grinders.label")} last={last}>
      <GrinderPicker value={grinderId} onChange={patchGrinder} method={method} />
    </Row>
  );
  const settingRow = (last: boolean) =>
    baseGrind && (
      <GrindSettingControl
        key={`${grinderId}-${method}`}
        base={baseGrind}
        current={correction}
        compact={lg && !touch}
        last={last}
        methodName={methodInfo?.name ?? method}
        lesson={moveLine?.line}
        restore={
          undo && restoreSetting
            ? {
                value: formatSetting(restoreSetting.at, restoreSetting.grinder.kind, restoreSetting.grinder),
                run: () => setGrindCorrection(undo.correction),
              }
            : undefined
        }
        onNudge={patchCorrection}
        onSet={setGrindCorrection}
        onUse={takeKaffeNumber}
      />
    );
  const noGrinderNote = !kitchenGrinder && (
    <p className="px-4 pt-2 pb-2.5 text-[13px] leading-[1.45] text-muted">{t("grinders.choose")}</p>
  );
  const grinderWarn =
    kitchenGrinder && !grinderFitsMethod(kitchenGrinder, method) ? (
      <div className="mt-2 text-[12px] leading-relaxed text-orange">
        <Short text={t("grinders.notEspresso", { name: `${kitchenGrinder.brand} ${kitchenGrinder.name}` })} />
      </div>
    ) : null;
  const grindInfoBody = (
    <>
      <p>{t("grinders.help")}</p>
      {grindSetting && <p className="mt-1">{t("grinders.offsetHelp")}</p>}
      {kitchenGrinder?.note && <p className="mt-1">{kitchenGrinder.note}</p>}
    </>
  );
  const autoStartToggle = (
    <Toggle
      on={scaleAuto}
      onChange={(v) => {
        setScaleAuto(v);
        saveScaleAutoStart(v);
      }}
    />
  );
  /** The kitchen sheet: the same state as the cards (the ⋯ menu and the phone Water tile open it). */
  const kitchenRows = (
    <>
      <Card>
        {altitudeRow(false)}
        {waterBtn(false)}
        <ScaleButton variant="row" />
        <div className="border-t border-line" />
        <Row inline label={t("scale.autoStart")} hint={<Info title={t("scale.autoStart")}><p>{t("scale.autoStartHelp")}</p></Info>}>
          {autoStartToggle}
        </Row>
        {grinderRow(!baseGrind)}
        {settingRow(true)}
        {noGrinderNote}
      </Card>
      {grinderWarn}
      {boilWarn}
    </>
  );
  const sheetShell = (titleKey: MessageKey, id: string, onClose: () => void, body: ReactNode, extra?: ReactNode) => (
    <Sheet onClose={onClose} labelledBy={id} className="max-h-[88vh] max-w-md bg-card">
      {(close) => (
        <>
          <div data-sheet-drag className="flex items-center gap-1.5 px-5 pt-3 pb-2">
            <h3 id={id} className="text-[18px] font-semibold text-fg">
              {t(titleKey)}
            </h3>
            {extra}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{body}</div>
          <div className="px-5 pt-2 pb-4">
            <Button className="w-full" onClick={close}>
              {t("brew.phase.done")}
            </Button>
          </div>
        </>
      )}
    </Sheet>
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
                  to: localClicks(grindSetting.label.split(" · ")[0], locale),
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
  // ---- Six cards (desktop) and six tiles + sheets (phone) share these pieces ----
  const coffeeTitle = usingBag ? activeCoffee?.name || t("brew.thisBag") : (snap?.label ?? t("brew.noRoast"));
  const roastSwitch = (
    <div role="radiogroup" aria-label={t("brew.roast")} className="@container flex rounded-xl bg-card2 p-0.5">
      {STYLES.map((s) => {
        const on = style === s.id;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={!usingBag && !!snap}
            onClick={() => (usingBag ? patchBag({ roastStyle: s.id }) : setLooseStyle(s.id))}
            className={`min-h-8 flex-1 whitespace-nowrap rounded-lg px-1 text-[13px] font-semibold @max-[11rem]:px-0.5 @max-[11rem]:text-[12px] ${on ? "bg-accent text-on-accent" : "text-muted"}`}
          >
            {styleLabel(s.id, t)}
          </button>
        );
      })}
    </div>
  );
  const wantLabel = bag.flavors.length ? bag.flavors.map((id) => flavorLabel(id, t)).join(" · ") : t("common.neutral");
  /** The Coffee card: the switch, then the four fields that move the recipe most, editable in place. */
  const coffeeRows = usingBag ? (
    <>
      <Row dense inline label={t("studio.process")}>
        <Select value={bag.process} onChange={(id) => patchBag({ process: id as BrewBag["process"] })}>
          {PROCESSES.map((p) => (
            <option key={p.id} value={p.id}>
              {processLabel(p.id, t)}
            </option>
          ))}
        </Select>
      </Row>
      <Row dense inline label={t("studio.origin")}>
        <Select value={bag.originId ?? ""} onChange={setBagOrigin}>
          <option value="">{t("origin.unknown")}</option>
          {ORIGINS.map((o) => (
            <option key={o.id} value={o.id}>
              {originLabel(o.id, t, o.name)}
            </option>
          ))}
        </Select>
      </Row>
      <Row
        dense
        inline
        label={t("brew.days")}
        hint={
          restShown.restWarn ? (
            <Info title={t("brew.days")}>
              <p>{restShown.restWarn}</p>
            </Info>
          ) : undefined
        }
      >
        <RoastDateField compact days={days} onChange={setDays} />
      </Row>
      <Row dense inline label={t("brew.iWant")} last>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setCoffeeOpen(true)}
          className="min-h-8 min-w-0 truncate text-right text-[14px] font-medium text-accent-ink"
        >
          {wantLabel}
        </button>
      </Row>
    </>
  ) : (
    <>
      <Row dense inline label={t("brew.plannedAs")} last>
        <span className="truncate text-[14px] text-fg">
          {snap ? `${cap(snap.drinkPlan)} · ${cap(snap.brew)}` : t("brew.noRoast")}
        </span>
      </Row>
    </>
  );
  /** The full "Your coffee": My coffees / This bag / Profile and everything in them (All details, the phone Coffee tile). */
  const coffeeDetails = (
    <>
      {coffeeTabs("mb-2")}
      {coffeeContent(false)}
    </>
  );
  const weekCard = (() => {
    const week = weekStrip(journal, new Date());
    const loc = locale === "es" ? "es" : "en";
    const month = cap(new Date().toLocaleDateString(loc, { month: "long", year: "numeric" }));
    return (
      <Card className="mb-3 p-4">
        <h4 className="text-[15px] font-bold tracking-tight text-fg">{month}</h4>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center">
          {week.map((d) => (
            <div key={d.key} className={`rounded-2xl py-1.5 text-[12px] ${d.today ? "bg-hero text-hero-muted" : "text-muted"}`}>
              {d.date.toLocaleDateString(loc, { weekday: "short" })}
              <div className={`mt-0.5 text-[15px] font-semibold ${d.today ? "text-on-hero" : "text-fg"}`}>{d.date.getDate()}</div>
              <div aria-hidden="true" className={`h-2.5 text-[12px] leading-[10px] ${d.today ? "text-accent" : "text-accent-ink"}`}>
                {"•".repeat(Math.min(d.count, 3))}
              </div>
              {d.count > 0 && <span className="sr-only">{d.count}</span>}
            </div>
          ))}
        </div>
        <div className="mt-1 text-[12px] text-muted">{t("brew.week.dots")}</div>
      </Card>
    );
  })();

  // Grind · dial-in: the last cups of this coffee and the journal's next-brew suggestion, one tap from the card.
  // The setting leads (it is the number you turn the grinder to), so it never truncates away behind the grinder's
  // name; the name and the grind size sit on a smaller line under it.
  const grindHead = grindSetting ? localClicks(grindSetting.label.split(" · ")[0], locale) : grindLabel(shown.grind, t);
  const grindSub = grindSetting ? `${grindSetting.grinder.name} · ${grindLabel(shown.grind, t)}` : "";
  const dialShort = dialNext ? nextShort(dialNext) : undefined;
  function applyNext() {
    if (activeCoffee && dialNext) applyDial(activeCoffee, dialNext.from, { suggestion: true });
  }
  const dialEl =
    activeCoffee && usingBag ? (
      dialRows.length ? (
        <div data-testid="dial-in" className="mt-2">
          <div className="text-[12px] text-muted">{t("dial.lastN", { n: Math.min(5, dialRows.length) })}</div>
          <div className="mt-1.5">
            <CupDots rows={dialRows} />
          </div>
          {dialNext && dialShort && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-card2 py-1.5 pr-1.5 pl-3">
              <span className="min-w-0 text-[13px] leading-snug font-semibold text-fg">{t("dial.next", { what: dialShort })}</span>
              <button
                type="button"
                aria-label={t("dial.useAria", { what: dialShort })}
                onClick={applyNext}
                className="min-h-8 shrink-0 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent"
              >
                {t("dial.use")}
              </button>
            </div>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setGrindOpen(false);
              setDialOpen(true);
            }}
            className="mt-2 min-h-6 text-[13px] font-semibold text-accent-ink"
          >
            {t("dial.allCups")} <span aria-hidden="true">›</span>
          </button>
        </div>
      ) : (
        <p data-testid="dial-in" className="mt-2 text-[12px] leading-relaxed text-muted">
          {t("dial.first")}
        </p>
      )
    ) : (
      <button
        type="button"
        data-testid="dial-in"
        aria-haspopup="dialog"
        onClick={() => {
          setGrindOpen(false);
          setCoffeeOpen(true);
        }}
        className="mt-2 min-h-6 text-left text-[12px] leading-relaxed font-semibold text-accent-ink"
      >
        {t("dial.saveFirst")} <span aria-hidden="true">›</span>
      </button>
    );
  // Sheets keep the Grinder row first; the short desktop card leads with the setting, so its words show unscrolled.
  const grindRows = (controlFirst: boolean) => (
    <>
      {controlFirst && settingRow(false)}
      {grinderRow(!baseGrind)}
      {!controlFirst && settingRow(true)}
      {noGrinderNote}
    </>
  );

  // Timer: the scale and auto-start; Rate and Measure once there is a brew to rate.
  // A brew in the last 12 h (rated or not): Rate and Measure are about that cup.
  const brewed = pending != null && ratePending({ ...pending, done: false });
  const afterBtns = brewed ? (
    <div className="grid shrink-0 grid-cols-2 gap-2 pt-2">
      <Button variant="secondary" size="sm" onClick={() => openAfter("taste")}>
        ★ {t("after.rate")}
      </Button>
      <Button variant="secondary" size="sm" onClick={() => openAfter("extract")}>
        ◎ {t("after.measure")}
      </Button>
    </div>
  ) : (
    <p className="pt-2 text-[12px] leading-relaxed text-muted">{t("brew.afterBrewHint")}</p>
  );
  const timerRows = (
    <>
      <ScaleButton variant="row" dense />
      <div className="border-t border-line" />
      <Row dense inline label={t("scale.autoStart")} last hint={<Info title={t("scale.autoStart")}><p>{t("scale.autoStartHelp")}</p></Info>}>
        {autoStartToggle}
      </Row>
    </>
  );
  const sideSheet = "max-h-[88vh] bg-card sm:mr-3 sm:ml-auto sm:h-[calc(100dvh-1.5rem)] sm:max-h-none";
  const sheetHead = (id: string, title: ReactNode, close: () => void, eyebrow?: ReactNode) => (
    <div data-sheet-drag className="flex items-start justify-between gap-2 px-5 pt-3 pb-2">
      <div className="min-w-0">
        {eyebrow}
        <h3 id={id} className="text-[18px] font-semibold text-fg">
          {title}
        </h3>
      </div>
      <button type="button" className="min-h-8 shrink-0 px-1 text-[15px] font-medium text-accent-ink" onClick={close}>
        {t("common.close")}
      </button>
    </div>
  );
  /** Sheets the six cards and tiles open (Recipes and the overlays are separate). */
  const cardSheets = (
    <>
      {coffeeOpen &&
        sheetShell(
          "brew.coffee",
          "brew-coffee-title",
          () => setCoffeeOpen(false),
          coffeeDetails,
          <button type="button" aria-haspopup="dialog" onClick={showCoffees} className="ml-auto min-h-8 text-[14px] font-semibold text-accent-ink">
            {t("coffees.tab")} <span aria-hidden="true">›</span>
          </button>,
        )}
      {coffeesOpen && (
        <Sheet onClose={() => setCoffeesOpen(false)} labelledBy="brew-coffees-title" className={`${sideSheet} max-w-md`}>
          {(close) => (
            <>
              {sheetHead("brew-coffees-title", t("coffees.tab"), close)}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {weekCard}
                {coffeesBody}
              </div>
            </>
          )}
        </Sheet>
      )}
      {dialOpen && activeCoffee && (
        <Sheet onClose={() => setDialOpen(false)} labelledBy="brew-dial-title" className={`${sideSheet} max-w-[520px]`}>
          {(close) => (
            <>
              {sheetHead(
                "brew-dial-title",
                t("dial.sheetTitle", { n: dialRows.length }),
                close,
                <div className="truncate text-[12px] font-bold text-orange">
                  <span aria-hidden="true">● </span>
                  {[activeCoffee.name || t("brew.thisBag"), methodInfo?.name].filter(Boolean).join(" · ")}
                </div>,
              )}
              <div className="min-h-0 flex-1 overflow-y-auto pb-4">
                <DialInDetail
                  coffee={activeCoffee}
                  journal={withTasteNotes(journal, tastes)}
                  onApply={applyDial}
                  onGoals={setCoffeeGoals}
                  showCount={false}
                  card={autoBias != null && again == null && settingValue != null && yours != null ? { grinderId, to: settingValue, from: yours } : undefined}
                />
              </div>
            </>
          )}
        </Sheet>
      )}
      {brewerOpen &&
        sheetShell(
          "brew.brewer",
          "brew-brewer-title",
          () => setBrewerOpen(false),
          <div className="px-2 pb-2">
            <AllBrewersGrid
              method={method}
              onPick={(id) => {
                pickMethod(id, true);
                setBrewerOpen(false);
              }}
            />
          </div>,
        )}
      {grindOpen &&
        sheetShell(
          "common.grind",
          "brew-grind-title",
          () => setGrindOpen(false),
          <>
            <div className="px-2 pb-2">
              <div className="text-[22px] leading-tight font-bold tabular-nums">{grindHead}</div>
              {grindSub && <div className="mt-0.5 text-[13px] text-muted">{grindSub}</div>}
            </div>
            <Card>{grindRows(false)}</Card>
            {grinderWarn}
            <div className="px-2">{dialEl}</div>
          </>,
          <Info title={t("grinders.label")}>{grindInfoBody}</Info>,
        )}
      {timerSheetOpen &&
        sheetShell(
          "brew.timer",
          "brew-timer-title",
          () => setTimerSheetOpen(false),
          <>
            <Card>{timerRows}</Card>
            <div className="px-1">{afterBtns}</div>
          </>,
        )}
    </>
  );

  // Both layouts put this among the children of their root div. The key keeps it mounted when the width crosses `lg`,
  // so a brew in progress (and the Rate sheet) survives turning a tablet.
  const overlays = (
    <Fragment key="overlays">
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

      {kitchenOpen && sheetShell("brew.kitchenSetup", "brew-kitchen-title", () => setKitchenOpen(false), kitchenRows)}

      {timerBrew.current && (
        <BrewTimer
          {...timerBrew.current.props}
          onClose={() => setTimerOpen(false)}
          onDone={(actual, tab) => {
            const brewed = timerBrew.current!;
            // A coffee deleted in another tab meanwhile gets no journal entry and is not saved again.
            const coffee = coffees.find((c) => c.id === brewed.coffeeId);
            const entry = coffee && brewed.entry ? { ...brewed.entry, at: new Date().toISOString() } : undefined;
            if (entry) setJournal(recordBrew(actual ? { ...entry, actual } : entry, journal));
            if (coffee) setCoffees(upsertCoffee({ ...coffee, last: brewed.last }, coffees));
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
    </Fragment>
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

  const stepList = (
    <div
      id="recipe-panel"
      className={`${swap ? "opacity-0" : "opacity-100"} flex flex-col gap-2 transition-opacity duration-150 motion-reduce:transition-none`}
    >
      {dialNotes}
      {steps.map((step) => (
        <div key={`${step.at}-${step.title}`} className="rounded-2xl bg-card2 px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-[13px] font-bold text-accent-ink">{step.at}</span>
            <span className="min-w-0 flex-1 text-[14px] font-semibold text-fg">{step.title}</span>
            {step.toG != null && <span className="shrink-0 text-[13px] text-muted tabular-nums">{Math.round(step.toG)} g</span>}
            {step.note && (
              <Info title={step.title} align="end">
                {step.note}
              </Info>
            )}
          </div>
          {step.detail && (
            <p title={step.detail} className={`pl-[3.75rem] text-[12px] leading-relaxed text-muted ${learning ? "" : "line-clamp-2"}`}>
              {step.detail}
            </p>
          )}
        </div>
      ))}
    </div>
  );
  const recipesSheet = recipesOpen && (
    <Sheet onClose={() => setRecipesOpen(false)} labelledBy="brew-recipes-title" className={`${sideSheet} max-w-sm`}>
      {(close) => (
        <>
          <div data-sheet-drag className="flex items-baseline justify-between gap-2 px-5 pt-3 pb-2">
            <h3 id="brew-recipes-title" className="text-[18px] font-semibold text-fg">
              {t("brew.recipes")} <span className="text-[13px] font-normal text-muted">{pages.length}</span>
            </h3>
            <button type="button" className="min-h-8 px-1 text-[15px] font-medium text-accent-ink" onClick={close}>
              {t("common.close")}
            </button>
          </div>
          <div
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("button")) close();
            }}
          >
            <nav aria-label={t("common.recipe")} className="space-y-3">
              {recipeNav}
            </nav>
          </div>
        </>
      )}
    </Sheet>
  );

  if (lg) {
    const tech = mine ? undefined : techniques.find((x) => x.id === shown.technique);
    const title = mine ? mine.name : (tech?.name ?? methodInfo?.name ?? method);
    const styleDesc = mine ? mine.flavor : tech?.flavor;
    const totalG = shown.waterG + (shown.bypassG ?? 0);
    const lead = mine ? t("brew.mine") : shown.technique && shown.technique === recipe.suggestedTechnique ? t("brew.forYourCoffee") : undefined;
    const eyebrow = [lead, methodInfo?.name].filter(Boolean).join(" · ");
    const grams =
      shown.capacity?.concentrated && shown.bypassG != null
        ? `${shown.coffeeG} g · ${t("brew.brewerNote", { brew: shown.waterG, top: shown.bypassG })}`
        : `${shown.coffeeG} g → ${totalG} g`;
    const summary = [grams, degrees(shown.kettleC), shown.timeLabel, styleDesc].filter(Boolean).join(" · ");
    const tempPct = Math.round(Math.max(8, Math.min(100, ((shown.kettleC - 60) / 40) * 100)));
    const card = `flex min-w-0 flex-col p-4 ${fit ? "min-h-0" : ""}`;
    const body = (children: ReactNode) => (
      <ScrollFade inner={fit} className="-mx-4 px-4">
        {children}
      </ScrollFade>
    );
    return (
      <div className={`w-full ${fit ? "flex h-[calc(100dvh-2.5rem)] min-h-0 flex-col" : ""}`}>
        <h2 className="sr-only">{t("brew.title")}</h2>
        {learning && <p className="mb-3 text-[12px] leading-relaxed text-muted">{t("brew.intro")}</p>}
        {/* The timer is a full-screen dialog: the dashboard under it is inert (keyboard and screen readers stay in the timer). */}
        <div inert={timerOpen} aria-hidden={timerOpen || undefined} className={`flex min-w-0 flex-col gap-4 ${fit ? "min-h-0 flex-1" : ""}`}>
          <section
            ref={recipeRef}
            data-testid="brew-banner"
            className={`flex shrink-0 scroll-mt-5 flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl bg-hero px-7 text-on-hero ${fit ? "py-4" : "py-5"}`}
          >
            <div className="min-w-0 flex-[1_1_480px]">
              <div className="truncate text-[13px] font-semibold tracking-[0.04em] text-hero-muted uppercase">{eyebrow}</div>
              <div className="mt-1 flex min-w-0 items-center gap-3">
                <h1 className="min-w-0 truncate text-[30px] leading-tight font-bold tracking-tight">{title}</h1>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setRecipesOpen(true)}
                  className="flex h-8 shrink-0 items-center rounded-full border border-white/25 px-3 text-[14px] font-semibold text-hero-muted"
                >
                  {t("brew.recipesPill", { n: pages.length })}
                  <span aria-hidden="true" className="ml-1">▾</span>
                </button>
              </div>
              <p className="mt-1 truncate text-[15px] text-hero-muted">{summary}</p>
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

          <div
            className={`grid min-w-0 grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] ${fit ? "min-h-0 flex-1" : ""}`}
          >
            <div data-testid="brew-cards" className={`grid min-w-0 grid-cols-3 gap-3.5 ${fit ? "min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
              <Card className={card}>
                <BrewerCard method={method} recent={recentBrewers} onPick={pickMethod} />
              </Card>

              <Card className={card}>
                <div data-tone="orange" className="flex items-center gap-1.5">
                  <h3 className={`${cardHead} text-orange`}>{t("brew.coffee")}</h3>
                  {restShown.restWarn && (
                    <>
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-orange" />
                      <span className="sr-only">{t("brew.phase.needs")}</span>
                    </>
                  )}
                  <Info title={t("brew.yourCoffee")}>{coffeeExplainBody}</Info>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={showCoffees}
                    className="ml-auto min-h-6 shrink-0 text-[12px] font-semibold text-accent-ink"
                  >
                    {t("coffees.tab")} <span aria-hidden="true">›</span>
                  </button>
                </div>
                <div className="mt-1 mb-2 truncate text-[18px] font-bold">{coffeeTitle}</div>
                {body(
                  <>
                    {roastSwitch}
                    <div className="-mx-4 mt-1">{coffeeRows}</div>
                  </>,
                )}
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setCoffeeOpen(true)}
                  className="mt-1 min-h-6 shrink-0 self-start text-[13px] font-semibold text-accent-ink"
                >
                  {t("brew.allDetails")} <span aria-hidden="true">›</span>
                </button>
              </Card>

              <Card className={card}>
                <div className="flex items-center gap-1.5">
                  <h3 className={cardHead}>{t("brew.cup")}</h3>
                  {lockInfo}
                  <span className="ml-auto min-w-0 text-right text-[12px] leading-tight text-muted tabular-nums">
                    {topUpLine ?? `${shown.coffeeG} g : ${shown.waterG} g`}
                  </span>
                </div>
                <div className="mt-1 text-[34px] leading-none font-bold tracking-tight tabular-nums">{shown.ratio}</div>
                {body(<div className="-mx-4 mt-1">{cupRows}</div>)}
              </Card>

              <Card className={card}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className={cardHead}>{t("common.water")}</h3>
                  <span className="text-[12px] text-muted">{t("brew.kettle")}</span>
                </div>
                <div className="mt-1 text-[34px] leading-none font-bold tracking-tight tabular-nums">{degrees(shown.kettleC)}</div>
                <div aria-hidden="true" className="mt-2.5 h-1.5 shrink-0 overflow-hidden rounded-full bg-card2">
                  <div className="h-full rounded-full bg-warm" style={{ width: `${tempPct}%` }} />
                </div>
                {body(
                  <>
                    <div className="-mx-4 mt-2">
                      {waterBtn(false)}
                      {altitudeRow(true)}
                    </div>
                    {boilWarn}
                  </>,
                )}
              </Card>

              <Card className={card}>
                <div className="flex items-center gap-1.5">
                  <h3 className={cardHead}>{t("dial.title")}</h3>
                  <Info title={t("grinders.label")}>{grindInfoBody}</Info>
                </div>
                <div className={`mt-1 font-bold tracking-tight tabular-nums ${grindSetting ? "text-[30px] leading-none" : "text-[20px] leading-tight"}`}>{grindHead}</div>
                {grindSub && <div className="mt-1 truncate text-[12px] text-muted" title={grindSub}>{grindSub}</div>}
                {body(
                  <>
                    <div className="-mx-4 mt-1">{grindRows(true)}</div>
                    {grinderWarn}
                    {dialEl}
                  </>,
                )}
              </Card>

              <Card className={card}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className={cardHead}>{t("brew.timer")}</h3>
                  <span className="text-[12px] text-muted">{t("share.steps", { n: steps.length })}</span>
                </div>
                <div className="mt-1 text-[34px] leading-none font-bold tracking-tight tabular-nums">{shown.timeLabel}</div>
                {body(
                  <>
                    <div className="-mx-4 mt-1">{timerRows}</div>
                    {afterBtns}
                  </>,
                )}
              </Card>
            </div>

            <Card className={`flex min-w-0 flex-col p-5 ${fit ? "min-h-0" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 id="brew-steps" className={`${cardHead} scroll-mt-5`}>
                  {t("brew.steps")}
                </h3>
                <span className="text-[13px] text-muted">{t("brew.totalTime", { time: shown.timeLabel })}</span>
              </div>
              {recipeStatus}
              <ScrollFade inner={fit} className="pt-3">
                {stepList}
              </ScrollFade>
              {shareNoteEl}
              {warningsEl && <div className="shrink-0 pt-3">{warningsEl}</div>}
            </Card>
          </div>
        </div>
        {recipesSheet}
        {cardSheets}
        {overlays}
      </div>
    );
  }

  const phoneTech = mine ? undefined : techniques.find((x) => x.id === shown.technique);
  const phoneTitle = mine ? mine.name : (phoneTech?.name ?? methodInfo?.name ?? method);
  const phoneLead = mine ? t("brew.mine") : shown.technique && shown.technique === recipe.suggestedTechnique ? t("brew.forYourCoffee") : undefined;
  const phoneEyebrow = [phoneLead, methodInfo?.name].filter(Boolean).join(" · ");
  const phoneLine = [mine ? mine.flavor : phoneTech?.flavor, shown.timeLabel].filter(Boolean).join(" · ");
  const tile = "obsidian min-w-0 rounded-3xl p-3.5 text-left";
  const statLabel = "text-[12px] font-semibold text-muted";
  const statValue = "truncate text-[24px] leading-tight font-bold tracking-tight tabular-nums";
  const sub = "truncate text-[12px] text-muted";
  const recentOther = stripBrewers(recentBrewers, method).find((id) => id !== method);
  const recentName = recentOther ? BREW_METHODS.find((m) => m.id === recentOther)?.name : undefined;
  const tileHead = (label: string, cls = "") => (
    <div className={`${statLabel} ${cls}`}>
      {label} <span aria-hidden="true">›</span>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 p-4 pb-44">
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

      <div data-testid="brew-stats" className="grid grid-cols-2 gap-2.5">
        <button type="button" data-testid="tile-brewer" aria-haspopup="dialog" onClick={() => setBrewerOpen(true)} className={tile}>
          {tileHead(t("brew.brewer"))}
          <div className={statValue}>{methodInfo?.name ?? method}</div>
          <div className={sub}>{recentName ? t("brew.recentOne", { name: recentName }) : " "}</div>
        </button>
        <button type="button" data-testid="tile-coffee" aria-haspopup="dialog" onClick={() => setCoffeeOpen(true)} className={`${tile} ring-2 ring-orange ring-inset`}>
          {tileHead(t("brew.coffee"), "text-orange")}
          <div className="truncate text-[18px] leading-tight font-bold">{coffeeTitle}</div>
          <div className={sub}>
            {[usingBag ? processLabel(bag.process, t) : snap?.process ? processLabel(snap.process, t) : undefined, styleLabel(style, t)].filter(Boolean).join(" · ")}
          </div>
        </button>
        <button type="button" data-testid="tile-cup" aria-haspopup="dialog" onClick={() => setCupOpen(true)} className={tile}>
          {tileHead(t("brew.cup"))}
          <div className={statValue}>{shown.ratio}</div>
          <div className={`${sub} tabular-nums`}>
            {shown.coffeeG} g : {shown.waterG} g{shown.bypassG ? ` + ${shown.bypassG} g` : ""}
          </div>
        </button>
        <button type="button" data-testid="tile-kitchen" aria-haspopup="dialog" onClick={() => setKitchenOpen(true)} className={tile}>
          {tileHead(t("brew.kitchen"))}
          <div className={statValue}>{degrees(shown.kettleC)}</div>
          <div className={sub}>
            {t(waterLabelKey(waterChoice.pick) as MessageKey)} · {kitchenM != null ? `${kitchenM} m` : "— m"}
          </div>
        </button>
        <button type="button" data-testid="tile-grind" aria-haspopup="dialog" onClick={() => setGrindOpen(true)} className={tile}>
          {tileHead(t("common.grind"))}
          <div className={statValue}>{grindHead}</div>
          <div data-testid="tile-grind-note" className={!tileNote && dialShort ? "truncate text-[12px] font-semibold text-accent-ink" : sub}>
            {tileNote ?? (dialShort ? t("dial.tileNext", { what: dialShort }) : grindSub || " ")}
          </div>
        </button>
        <button type="button" data-testid="tile-timer" aria-haspopup="dialog" onClick={() => setTimerSheetOpen(true)} className={tile}>
          {tileHead(t("brew.timer"))}
          <div className={statValue}>{shown.timeLabel}</div>
          <div className={sub}>
            {t("share.steps", { n: steps.length })} · {scaleOn ? t("scale.on") : t("scale.off")}
          </div>
        </button>
      </div>
      {cupOpen &&
        sheetShell(
          "brew.cup",
          "brew-cup-title",
          () => setCupOpen(false),
          <>
            <Card>{cupRows}</Card>
            {topUpLine && <div className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{topUpLine}</div>}
          </>,
          lockInfo,
        )}
      {cardSheets}

      <div className="min-w-0 space-y-3">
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
              className={`popover absolute inset-x-0 top-full z-[31] mt-1 overflow-y-auto overscroll-contain rounded-2xl bg-card2 p-3 shadow-2xl ring-1 ring-line transition-[opacity,transform] duration-[180ms] motion-reduce:transition-none ${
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
            <h3 id="brew-steps" className="scroll-mt-24 text-[15px] font-semibold text-fg">{t("brew.steps")}</h3>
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
          <div className="px-3 pb-3">{afterBtns}</div>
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

      {recipesSheet}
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
