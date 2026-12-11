import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BrewIcon } from "../components/BrewIcon";
import BrewRecipeSheet from "../components/BrewRecipeSheet";
import ExtractCard from "../components/ExtractCard";
import { BrewTimer } from "../components/BrewTimer";
import { ScaleButton } from "../components/ScalePanels";
import { loadScaleAutoStart, saveScaleAutoStart } from "../lib/scale/prefs";
import { TasteCard } from "../components/TasteCard";
import { MyCoffees } from "../components/MyCoffees";
import {
  lastTasteFor,
  loadCoffees,
  lotOf,
  newCoffeeId,
  removeCoffee,
  setCoffeeArchived,
  upsertCoffee,
  type Coffee,
} from "../lib/coffees";
import { biasedSetting, closestOffset, coffeeCalibration, nextDial, sameBand } from "../lib/dialIn";
import { journalForLot, loadJournal, recordBrew, recordTaste, removeJournalForLot, withTasteNotes, type JournalEntry } from "../lib/journal";
import { importPackExtras, packExtras } from "../lib/brewPack";
import { ratioFactor, tasteTips } from "../lib/taste";
import { loadTastes, type TasteEntry } from "../../shared/lib/tasteLog";
import { Card, DraftNumber, Field, Pill, Row, Select, Toggle } from "../../shared/components/ui";
import {
  BREW_METHODS,
  METHOD_NAME,
  bagBrewFields,
  defaultDays,
  defaultMethod,
  leanFlavorsForVariety,
  loadBrewBag,
  loadKitchenAltitudeM,
  loadKitchenWater,
  saveKitchenWater,
  WATERS,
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
  type WaterId,
} from "../lib/brewCatalogue";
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
import { useSuppressCoachFab } from "../../shared/hooks/coachFabGate";
import { publishBrewScreen } from "../lib/ai/brewContext";
import { smoothBehavior } from "../../shared/lib/motion";

// The water sheet is rarely opened; keep it out of the first load.
const WaterTool = lazy(() => import("../components/WaterTool"));

export default function BrewPage({
  attach,
  setAttach,
  studioIntent,
  library,
  source,
  setSource,
  openMine,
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
  const [water, setWater] = useState<WaterId>(() => loadKitchenWater());
  const [method, setMethod] = useState<BrewMethod>(() => defaultMethod(snap?.brew ?? "filter"));
  const [daysTyped, setDaysTyped] = useState(() => daysSinceRoast(snap?.roastedOn) ?? defaultDays(snap?.drinkPlan ?? "rest"));
  const [looseStyle, setLooseStyle] = useState<RoastStyleId>(snap?.roastStyle ?? "light");
  const [doseTyped, setDoseTyped] = useState<number | undefined>();
  const [cupTarget, setCupTarget] = useState<number | undefined>();
  const [ratioTyped, setRatio] = useState<number | undefined>();
  const [technique, setTechnique] = useState<string | undefined>();
  const [techMode, setTechMode] = useState<TechniqueMode>(() => loadBrewStyle());
  const roastTab = source;
  const setRoastTab = setSource;
  const [grindOffKey, setGrindOffKey] = useState<string>();
  const [ratioOffKey, setRatioOffKey] = useState<string>();
  const [pendingSetting, setPendingSetting] = useState<number>();
  const [timerOpen, setTimerOpen] = useState(false);
  const [allTechniques, setAllTechniques] = useState(false);
  const tasteRef = useRef<HTMLElement>(null);
  const recipeRef = useRef<HTMLElement>(null);
  const brewerRowRef = useRef<HTMLDivElement>(null);
  const [bag, setBag] = useState<BrewBag>(() => loadBrewBag());
  const [coffees, setCoffees] = useState<Coffee[]>(() => loadCoffees());
  const [coffeeId, setCoffeeId] = useState<string | undefined>();
  const [editingCoffee, setEditingCoffee] = useState(false);
  const [newName, setNewName] = useState("");
  const [journal, setJournal] = useState<JournalEntry[]>(() => loadJournal());
  const [tastes, setTastes] = useState<TasteEntry[]>(() => loadTastes());
  const [waterOpen, setWaterOpen] = useState(false);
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
  } as const;
  const recipe = useMemo(
    () => recommendBrew({ ...brewInput, technique, techniqueMode: techMode }),
    [method, style, snap, days, kitchenM, dose, ratio, technique, techMode, usingBag, bag, locale, water, cupTarget],
  );
  // Difficulty badge per technique, and what Everyday leaves out of the tuned pick for this coffee.
  const difficulty = useMemo(() => {
    const out: Record<string, Difficulty> = {};
    for (const x of techniquesFor(method, locale)) {
      out[x.id] = techniqueDifficulty(recommendBrew({ ...brewInput, technique: x.id, techniqueMode: "tuned" }).steps);
    }
    return out;
  }, [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget]);
  const tunedCard = useMemo(
    () => recommendBrew({ ...brewInput, technique: undefined, techniqueMode: "tuned" }),
    [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget],
  );
  const everydayCard = useMemo(
    () => recommendBrew({ ...brewInput, technique: undefined, techniqueMode: "everyday" }),
    [method, style, snap, days, kitchenM, dose, ratio, usingBag, bag, locale, water, cupTarget],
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
  const shown = mine ? viewUserRecipe(mine, kitchenM, locale) : recipe;
  // The floating coach button reads this when it opens, and steps aside while the timer is up.
  useSuppressCoachFab(timerOpen);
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

  // Keep the picked brewer in view on the phone row, also when a shared recipe switches it.
  // Scrolls the row only: scrollIntoView would also jump the page.
  useEffect(() => {
    const row = brewerRowRef.current;
    const tile = row?.querySelector<HTMLElement>("[data-on]");
    if (!row || !tile || row.scrollWidth <= row.clientWidth) return;
    const left = tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left) });
  }, [method]);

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

  function saveAsCoffee() {
    const name =
      newName.trim() ||
      (bag.originId ? originLabel(bag.originId, t, originById(bag.originId).name) : bagFields.varietyName) ||
      t("brew.thisBag");
    const c: Coffee = { id: newCoffeeId(), name, bag, createdAt: new Date().toISOString(), last: lastUsed() };
    setCoffees(upsertCoffee(c, coffees));
    setCoffeeId(c.id);
    setNewName("");
    setRoastTab("coffees");
  }

  /** The brew on the card as a journal entry, when a saved coffee is in use. */
  function journalEntry(): JournalEntry | undefined {
    if (!activeCoffee || !usingBag) return undefined;
    const water = shown.waterG + (shown.bypassG ?? 0);
    return {
      at: new Date().toISOString(),
      lot: lotOf(activeCoffee.id),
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
    shown.technique ? ` · ${techniques.find((x) => x.id === shown.technique)?.name ?? ""}` : ""
  }`;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-[22px] font-semibold">{t("brew.title")}</h2>
          <button
            type="button"
            className="ml-auto rounded-lg bg-card px-3 py-1.5 text-[13px] font-medium text-blue"
            onClick={() => setWaterOpen(true)}
          >
            {t("water.open")}
          </button>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{t("brew.intro")}</p>
      </div>

      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.brewer")}</h3>
        {/* One swipeable row on phones; fifteen tiles in a grid would fill the whole first screen. */}
        <div
          ref={brewerRowRef}
          className="relative -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0"
        >
          {BREW_METHODS.map((m) => {
            const on = method === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-on={on || undefined}
                aria-pressed={on}
                onClick={() => {
                  setMethod(m.id);
                  setDose(undefined);
                  setRatio(undefined);
                  setTechnique(undefined);
                  setMineId(undefined);
                }}
                className={`flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2.5 sm:w-auto sm:px-2 sm:py-3 ${
                  on ? "bg-card2 text-white ring-1 ring-blue ring-inset" : "bg-card text-muted"
                }`}
              >
                <BrewIcon id={m.id} className={`h-8 w-8 sm:h-10 sm:w-10 ${on ? "text-blue" : "text-label"}`} />
                <span className="text-center text-[11px] font-semibold leading-tight">{m.name}</span>
              </button>
            );
          })}
        </div>
        {methodInfo && (
          <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">
            {defText(`methodBlurb.${methodInfo.id}` as MessageKey, t, methodInfo.blurb)}
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.yourCoffee")}</h3>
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
              className={`flex-1 rounded-md px-3 py-2 text-[13px] font-semibold ${
                roastTab === id ? "bg-blue text-white" : "text-muted"
              }`}
              onClick={() => {
                setRoastTab(id);
                setTechnique(undefined);
                setEditingCoffee(false);
                // "This bag" is a loose bag again, not the saved coffee.
                if (id === "bag") setCoffeeId(undefined);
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
                  className="w-full max-w-none appearance-none bg-transparent text-left text-[15px] font-medium text-blue outline-none sm:max-w-[240px] sm:text-right"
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
              <Row label={t("brew.name")}>
                <span className="text-[15px] text-white">{snap?.label ?? t("common.none")}</span>
              </Row>
              {snap ? (
                <Row label={t("brew.plannedAs")} last={!snap.flavors.length}>
                  <span className="text-[15px] text-white">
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
                          looseStyle === s.id ? "bg-blue text-white" : "text-muted"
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
                  <span className="text-[15px] text-white">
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
                dragging ? "border-blue bg-card2" : "border-line bg-card"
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
              <div className="text-[13px] font-medium text-white">{t("brew.dropKpro")}</div>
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
                    className="min-w-0 flex-1 rounded-xl bg-card2 px-3 py-2 text-[14px] text-white outline-none placeholder:text-muted"
                  />
                  <button
                    type="button"
                    className="rounded-xl bg-blue px-4 py-2 text-[13px] font-semibold text-white"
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
            <Card>
              <Row label={t("brew.roast")}>
                <div className="flex w-full rounded-lg bg-card2 p-0.5 sm:w-auto">
                  {STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold sm:flex-none ${
                        bag.roastStyle === s.id ? "bg-blue text-white" : "text-muted"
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
                  className="w-24 bg-transparent text-right text-[15px] text-white outline-none placeholder:text-muted"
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
                        selected ? "ring-2 ring-blue" : ""
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue text-[11px] font-bold text-white">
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
            <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{t("brew.bagHelp")}</p>
            {!activeCoffee && (
              <Card className="mt-2 p-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("coffees.saveAs")}</div>
                <div className="flex gap-2">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t("coffees.namePh")}
                    aria-label={t("coffees.name")}
                    className="min-w-0 flex-1 rounded-xl bg-card2 px-3 py-2 text-[14px] text-white outline-none placeholder:text-muted"
                  />
                  <button type="button" className="rounded-xl bg-blue px-4 py-2 text-[13px] font-semibold text-white" onClick={saveAsCoffee}>
                    {t("coffees.save")}
                  </button>
                </div>
              </Card>
            )}
          </>
        )}
        {lastCup && (
          <Card className="mt-2 space-y-1 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("coffees.lastCup")}</div>
            <p className="text-[13px] leading-relaxed text-white">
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
              <p key={tip.key} className="text-[13px] leading-relaxed text-white">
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
        <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{restShown.restLabel}</p>
        {restShown.restWarn && (
          <p className="mt-2 px-1 text-[12px] leading-relaxed text-orange">{restShown.restWarn}</p>
        )}
      </section>

      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.mine")}</h3>
        {mineOnMethod.length > 0 && (
          <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {mineOnMethod.map((item) => {
              const on = mineId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl px-3 py-3 ${on ? "bg-blue text-white" : "bg-card text-label"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMineId(on ? undefined : item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-[14px] font-semibold">{item.name}</div>
                      {item.flavor && (
                        <p className={`mt-1 text-[12px] leading-snug ${on ? "text-white" : "text-label"}`}>
                          {item.flavor}
                        </p>
                      )}
                      <p className={`mt-0.5 text-[12px] leading-snug ${on ? "text-white/70" : "text-muted"}`}>
                        {item.origin}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        type="button"
                        className={`text-[12px] font-semibold ${on ? "text-white" : "text-blue"}`}
                        onClick={() => {
                          setMineId(item.id);
                          setSheet(item);
                        }}
                      >
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        className={`text-[12px] font-semibold ${on ? "text-white/80" : "text-orange"}`}
                        onClick={() => deleteMine(item.id)}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 px-1">
          <button type="button" className="rounded-lg bg-card px-3 py-2 text-[13px] font-medium text-blue" onClick={openBlankSheet}>
            {t("brew.newRecipe")}
          </button>
          <button type="button" className="rounded-lg bg-card px-3 py-2 text-[13px] font-medium text-blue" onClick={() => recipeFileRef.current?.click()}>
            {t("common.import")}
          </button>
          {mine && (
            <button
              type="button"
              className="rounded-lg bg-card px-3 py-2 text-[13px] font-medium text-blue"
              onClick={() => downloadText(recipeFileName(mine), serializeRecipe(mine))}
            >
              {t("common.export")}
            </button>
          )}
          {(mineItems.length > 0 || coffees.length > 0 || journal.length > 0) && (
            <button
              type="button"
              className="rounded-lg bg-card px-3 py-2 text-[13px] font-medium text-blue"
              onClick={() => downloadText("kaffe-brew-recipes.json", serializePack(mineItems, packExtras()))}
            >
              {t("brew.exportAll")}
            </button>
          )}
        </div>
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
        <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{t("brew.mineHelp")}</p>
        {recipeError && <p className="mt-2 px-1 text-[12px] text-red">{recipeError}</p>}
        {packNote && <p className="mt-2 px-1 text-[12px] text-green">{packNote}</p>}
      </section>

      {techniques.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">
            {method === "switch" ? t("brew.switchValve") : t("brew.compRecipe")}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {techniques.map((m) => {
              const on = !mine && recipe.technique === m.id;
              const suggested = recipe.suggestedTechnique === m.id;
              // Phones show the pick and the suggestion first; the rest wait behind "Show all".
              const tucked = !allTechniques && !on && !suggested;
              return (
                <div
                  key={m.id}
                  className={`rounded-2xl px-3 py-3 ${on ? "bg-blue text-white" : "bg-card text-label"} ${
                    tucked ? "hidden sm:block" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMineId(undefined);
                        setTechnique(m.id);
                        setTechMode(m.id === everydayTechniqueId(method) ? "everyday" : "tuned");
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold">{m.name}</span>
                        {difficulty[m.id] && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              on ? "bg-white/20 text-white" : "bg-card2 text-muted"
                            }`}
                          >
                            {t(`brew.difficulty.${difficulty[m.id]}` as MessageKey)}
                          </span>
                        )}
                        {suggested && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              on ? "bg-white/20 text-white" : "bg-orange/15 text-orange"
                            }`}
                          >
                            {t("common.suggested")}
                          </span>
                        )}
                      </div>
                      <p className={`mt-1 text-[12px] font-medium leading-snug ${on ? "text-white" : "text-label"}`}>
                        {m.flavor}
                      </p>
                      <p className={`mt-0.5 text-[12px] leading-snug ${on ? "text-white/80" : "text-muted"}`}>
                        {m.mechanic}
                      </p>
                      {m.origin && (
                        <p className={`mt-1.5 text-[11px] leading-snug ${on ? "text-white/70" : "text-muted"}`}>
                          {m.origin}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`shrink-0 text-[12px] font-semibold ${on ? "text-white" : "text-blue"}`}
                      onClick={() => openCreateSheet(m.id)}
                    >
                      {t("common.edit")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {techniques.length > 2 && (
            <button
              type="button"
              aria-expanded={allTechniques}
              onClick={() => setAllTechniques((v) => !v)}
              className="mt-2 w-full rounded-xl bg-card px-3 py-2.5 text-[13px] font-semibold text-blue sm:hidden"
            >
              {allTechniques ? t("brew.showFewer") : t("brew.showAllRecipes", { n: techniques.length })}
            </button>
          )}
          <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">
            {techniques.length > 1 ? t("brew.compHelpMany") : t("brew.compHelpOne")}
          </p>
        </section>
      )}

      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.kitchen")}</h3>
        <Card>
          <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <div className="text-[15px] text-white">{t("brew.kitchenAlt")}</div>
              <div className={`mt-0.5 text-[12px] leading-snug ${shown.boilC != null ? "text-muted" : "text-orange"}`}>
                {shown.boilC != null ? t("brew.boilsAt", { c: shown.boilC.toFixed(1) }) : t("brew.altHint")}{" "}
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
                className="w-16 bg-transparent text-right text-[15px] text-white outline-none placeholder:text-muted"
              />
              <span className="text-[13px] text-muted">m</span>
            </label>
          </div>
          <Row inline label={t("brew.water")}>
            <Select
              value={water}
              onChange={(v) => {
                const next = v as WaterId;
                setWater(next);
                saveKitchenWater(next);
              }}
            >
              {WATERS.map((w) => (
                <option key={w} value={w}>
                  {t(`water.${w}` as MessageKey)}
                </option>
              ))}
            </Select>
          </Row>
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
        <p className="mt-1 px-1 text-[12px] leading-relaxed text-muted">{t("scale.autoStartHelp")}</p>
        {grindSetting && <p className="mt-1 px-1 text-[12px] leading-relaxed text-muted">{t("grinders.offsetHelp")}</p>}
        {kitchenGrinder?.note && <p className="mt-1 px-1 text-[12px] leading-relaxed text-muted">{kitchenGrinder.note}</p>}
        {kitchenGrinder && !grinderFitsMethod(kitchenGrinder, method) && (
          <p className="mt-1 px-1 text-[12px] leading-relaxed text-orange">
            {t("grinders.notEspresso", { name: `${kitchenGrinder.brand} ${kitchenGrinder.name}` })}
          </p>
        )}
        {shown.cappedByBoil ? (
          <p className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
            {t("brew.warnCapped", { wanted: shown.wantedC.toFixed(0) })}
          </p>
        ) : (
          shown.boilC != null &&
          shown.boilC < 92 &&
          method !== "espresso" &&
          method !== "coldbrew" && (
            <p className="mt-2 px-1 text-[12px] leading-relaxed text-orange">
              {t("brew.warnSca", { boil: shown.boilC.toFixed(1) })}
            </p>
          )
        )}
      </section>

      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.cup")}</h3>
        <Card>
          <Row label={t("brew.dose")} inline>
            <DraftNumber
              key={`${method}-dose`}
              value={mine ? shown.coffeeG : (dose ?? recipe.coffeeG)}
              disabled={Boolean(mine)}
              step={0.5}
              onChange={setDose}
              onEmpty={() => setDose(undefined)}
              className="w-20 bg-transparent text-right text-[15px] text-white outline-none disabled:text-muted"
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
              className="w-20 bg-transparent text-right text-[15px] text-white outline-none disabled:text-muted"
            />
          </Row>
          <Row label={t("brew.inCup")} last inline>
            <span className="flex items-baseline gap-1">
              <DraftNumber
                key={`${method}-cup`}
                value={cupTarget ?? Math.round(drinkG(method, shown.coffeeG, shown.ratioN))}
                disabled={Boolean(mine)}
                step={5}
                onChange={(n) => setCupTarget(Math.max(10, Math.min(1500, n)))}
                onEmpty={() => setCupTarget(undefined)}
                className="w-20 bg-transparent text-right text-[15px] text-white outline-none disabled:text-muted"
              />
              <span className="text-[12px] text-muted">g</span>
            </span>
          </Row>
        </Card>
        <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">
          {mine
            ? t("brew.cupMine")
            : cupTarget != null
              ? t("brew.cupScaled", { cup: cupTarget, coffee: shown.coffeeG, ratio: shown.ratio })
              : t("brew.cupHelp")}
        </p>
      </section>

      <section ref={recipeRef} className="scroll-mt-28">
        <h3 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.startingCard")}</h3>
        {!mine && techniques.length > 0 && (
          <div className="mb-2">
            <div role="radiogroup" aria-label={t("brew.style.label")} className="flex rounded-lg bg-card2 p-0.5">
              {(
                [
                  ["tuned", t("brew.style.tuned")],
                  ["everyday", t("brew.style.everyday")],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={(shown.everyday ? "everyday" : "tuned") === id}
                  className={`flex-1 rounded-md px-3 py-2 text-[13px] font-semibold ${
                    (shown.everyday ? "everyday" : "tuned") === id ? "bg-blue text-white" : "text-muted"
                  }`}
                  onClick={() => chooseStyle(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 px-1 text-[12px] leading-relaxed text-muted">
              {!tunedDiffers
                ? t("brew.style.same")
                : skipsLine ?? t("brew.style.numbers")}
              {difficulty[shown.technique ?? ""] && (
                <span className="ml-1.5 rounded-full bg-card2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-label">
                  {t(`brew.difficulty.${difficulty[shown.technique ?? ""]}` as MessageKey)}
                </span>
              )}
            </p>
          </div>
        )}
        <Card>
          <Field
            label={t("common.ratio")}
            value={
              shown.bypassG
                ? t("brew.ratioCup", {
                    ratio: shown.ratio,
                    coffee: shown.coffeeG,
                    water: shown.waterG,
                    bypass: shown.bypassG,
                  })
                : t("brew.ratioPlain", {
                    ratio: shown.ratio,
                    coffee: shown.coffeeG,
                    water: shown.waterG,
                  })
            }
          />
          <Field label={t("common.water")} value={`${shown.kettleC.toFixed(1)} °C · ${shown.kettleNote}`} />
          <Field label={t("common.time")} value={shown.timeLabel} />
          <Field label={t("common.grind")} value={grindShown} />
          {(autoBias != null || autoRatio != null) && (
            <div className="space-y-0.5 px-4 pb-2.5 text-[12px] leading-relaxed text-blue">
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
          )}
          <Field label={t("common.rest")} value={restShown.restLabel} />
          {mine?.flavor && <Field label={t("common.flavor")} value={mine.flavor} />}
          {mine?.mechanic && <Field label={t("common.how")} value={mine.mechanic} />}
          {!mine && recipe.technique && techniques.length > 0 && (
            <Field
              label={t("common.recipe")}
              value={`${techniques.find((m) => m.id === recipe.technique)?.flavor ?? ""} · ${
                techniques.find((m) => m.id === recipe.technique)?.mechanic ?? recipe.technique
              }`}
            />
          )}
          {shown.origin && <Field label={t("common.source")} value={shown.origin} />}
          {shown.gaggiuino && <Field label="Gaggiuino" value={shown.gaggiuino} />}
        </Card>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("brew.steps")}</h3>
            {shown.origin && <p className="mt-0.5 text-[12px] leading-snug text-muted">{shown.origin}</p>}
            {aboutRecipe && <p className="mt-1 text-[13px] leading-relaxed text-label">{aboutRecipe}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-card text-blue disabled:text-muted"
              onClick={shareRecipe}
              disabled={!shareUrl}
              aria-label={t("share.button")}
              title={t("share.button")}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
              </svg>
            </button>
            <button
              type="button"
              className="rounded-full bg-blue px-4 py-1.5 text-[13px] font-semibold text-white"
              onClick={() => setTimerOpen(true)}
            >
              ▶ {t("timer.start")}
            </button>
          </div>
        </div>
        {shareNote && (
          <p role="status" className="mb-2 px-1 text-[12px] text-green">
            {shareNote}
          </p>
        )}
        <Card className="divide-y divide-line">
          {steps.map((step) => (
            <div key={`${step.at}-${step.title}`} className="flex gap-3 px-4 py-3">
              <div className="w-11 shrink-0 text-[12px] font-semibold text-blue sm:w-16">{step.at}</div>
              <div>
                <div className="text-[15px] font-medium text-white">{step.title}</div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-label">{step.detail}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <ExtractCard
        recipe={{
          method,
          coffeeG: shown.coffeeG,
          waterG: shown.waterG,
          bypassG: shown.bypassG,
          technique: shown.technique,
          grind: shown.grind,
          grindSetting,
          timeS: shown.timeS,
          kettleC: shown.kettleC,
          boilC: shown.boilC,
          cappedByBoil: shown.cappedByBoil,
        }}
      />

      <TasteCard
        ref={tasteRef}
        lot={lotKey}
        lotLabel={lotLabel}
        method={method}
        technique={shown.technique}
        grind={shown.grind}
        setting={grindSetting}
        ratioN={shown.ratioN}
        tunedHint={
          shown.everyday && tunedDiffers && !mine
            ? { name: techniques.find((x) => x.id === tunedCard.technique)?.name ?? "" }
            : undefined
        }
        onTryTuned={() => {
          chooseStyle("tuned");
          window.scrollTo({ top: 0, behavior: smoothBehavior() });
        }}
        onSaved={(taste) => {
          setTastes(loadTastes());
          const entry = journalEntry();
          if (entry) {
            setJournal(
              recordTaste(entry.lot, { balance: taste.balance, strength: taste.strength, stars: taste.stars, note: taste.note, flavors: taste.flavors }, entry, new Date(), journal),
            );
          }
          rememberLast();
        }}
      />

      {waterOpen && (
        <Suspense fallback={null}>
          <WaterTool onClose={() => setWaterOpen(false)} />
        </Suspense>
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
          onDone={(actual) => {
            const entry = journalEntry();
            if (entry) setJournal(recordBrew(actual ? { ...entry, actual } : entry, journal));
            rememberLast();
            setTimerOpen(false);
            window.setTimeout(() => tasteRef.current?.scrollIntoView({ behavior: smoothBehavior(), block: "start" }), 50);
          }}
        />
      )}

      {/* Phones: the recipe and Start stay under your thumb instead of five screens down. */}
      <div className="fixed inset-x-0 bottom-0 z-20 m-0 border-t border-line bg-ink/95 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-semibold text-white">{brewTitle}</div>
            <div className="truncate text-[12px] text-muted">
              {shown.coffeeG} g · {shown.waterG + (shown.bypassG ?? 0)} g · {shown.kettleC.toFixed(0)} °C ·{" "}
              {shown.timeLabel}
            </div>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-full bg-blue px-5 py-2.5 text-[15px] font-semibold text-white"
            onClick={() => setTimerOpen(true)}
          >
            ▶ {t("timer.start")}
          </button>
        </div>
      </div>

      {otherWarnings.length > 0 && (
        <Card className="space-y-2 p-4">
          {otherWarnings.map((w) => (
            <p key={w} className="text-[13px] leading-relaxed text-orange">
              {w}
            </p>
          ))}
        </Card>
      )}

      <Card className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("common.why")}</h3>
          <Pill tone="orange">{t("common.notALock")}</Pill>
        </div>
        {shown.why.map((line) => (
          <p key={line} className="text-[13px] leading-relaxed text-label">
            {line}
          </p>
        ))}
      </Card>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        {t("brew.sourcesLabel")} {shown.sources.join(" · ")} · <WhyLink target={{ topic: "brew", section: "competition" }} />
      </p>

      {sheet && (
        <BrewRecipeSheet
          draft={sheet}
          basedOn={sheet.forkedFrom}
          onClose={() => setSheet(null)}
          onSave={saveSheet}
          onDelete={mineItems.some((r) => r.id === sheet.id) ? deleteMine : undefined}
        />
      )}
    </div>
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
