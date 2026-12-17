/** Brew recommendation: turns a bean / roast / method query into a recipe (catalogue data lives in brewCatalogue.ts). */
import { type DrinkPlan } from "../../shared/lib/roastIntent";
import type { MessageKey } from "../../i18n/en";
import { translate } from "../../i18n/translate";
import { buildBrewSteps } from "./brewSteps";
import { type FlavorId, type ProcessId, type RoastStyleId } from "../../shared/lib/knowledge";
import type { BrewMethod } from "../../shared/lib/brewMethod";
import {
  ACID,
  BASE,
  BREW_METHODS,
  GASSY_RISKY,
  GRINDS,
  HEAVY,
  METHOD_NAME,
  bedResistsDose,
  boilingPointC,
  formatBrewTime,
  processClogsPaper,
  recipeOrigin,
  techniquesFor,
} from "./brewCatalogue";
import type {
  BrewCapacity,
  TechniqueMode,
  BrewAttach,
  BrewQuery,
  BrewRecipe,
  Grind,
  SwitchMode,
} from "./brewCatalogue";

/** Kaffe heuristic: wet grounds displace ~1 ml per g (bean solids ~1.2 g/ml plus trapped gas). */
export const GROUNDS_ML_PER_G = 1.0;
/** Kaffe heuristic: 5 % of the brewer stays empty for bloom, stir and press. */
export const BREWER_FILL_FRAC = 0.95;
/** Kaffe heuristic: below ~1:5 the bed does not wet evenly (WAC bypass recipes brew ~1:5 to 1:6). */
export const MIN_CONCENTRATE_RATIO = 5;

/** Most brew water (g) a brewer of `brewerMl` takes with `coffeeG` of grounds in it. */
export function brewerFitG(brewerMl: number, coffeeG: number): number {
  return Math.floor(BREWER_FILL_FRAC * brewerMl - GROUNDS_ML_PER_G * coffeeG);
}

export interface BrewerFitInput {
  coffeeG: number;
  waterG: number;
  bypassG?: number;
  cupG: number;
  brewerMl: number;
}

export interface BrewerFit {
  coffeeG: number;
  waterG: number;
  bypassG?: number;
  cupG: number;
  capacity: BrewCapacity;
}

/** Keep the cup, brew a concentrate that fits the brewer and top up after; split the dose when even that cannot fit. */
export function fitToBrewer(input: BrewerFitInput): BrewerFit {
  const { brewerMl } = input;
  let { coffeeG, waterG, bypassG, cupG } = input;
  const fitG = brewerFitG(brewerMl, coffeeG);
  let capacity: BrewCapacity = { brewerMl, fitG, concentrated: false, rounds: 1 };
  if (fitG / coffeeG < MIN_CONCENTRATE_RATIO && waterG > fitG) {
    // Smallest n whose dose / n brews at 1:5 or looser inside the brewer; the card shows one round.
    let n = 2;
    while (n < 40) {
      const c = Math.max(1, Math.round(coffeeG / n));
      if (brewerFitG(brewerMl, c) / c >= MIN_CONCENTRATE_RATIO) break;
      n++;
    }
    const c = Math.max(1, Math.round(coffeeG / n));
    const cupRound = Math.round(cupG / n);
    const fitRound = brewerFitG(brewerMl, c);
    waterG = Math.min(Math.round(waterG / n), fitRound);
    bypassG = Math.max(0, cupRound - waterG) || undefined;
    cupG = waterG + (bypassG ?? 0);
    coffeeG = c;
    capacity = { brewerMl, fitG: fitRound, concentrated: !!bypassG, rounds: n };
  } else if (waterG > fitG) {
    const excess = waterG - fitG;
    waterG = fitG;
    bypassG = (bypassG ?? 0) + excess;
    capacity = { ...capacity, concentrated: true };
  }
  return { coffeeG, waterG, bypassG, cupG, capacity };
}

/**
 * Pick a Switch valve pattern from roast style, flavor goals, and process.
 * Acid Light → Fukahori open pour. Heavy / Dark / natural → full steep.
 * Any gassy Rest → Super Hybrid (long bloom; Bull / Fukahori wait until degassed).
 * Otherwise Kasuya Super Hybrid (closed last pour, cooler finish).
 */
export function suggestedSwitchMode(
  style: RoastStyleId,
  flavors: FlavorId[] = [],
  process?: ProcessId,
  gassy?: boolean,
): SwitchMode {
  return suggestedTechniqueId("switch", style, flavors, process, gassy) as SwitchMode;
}

/** The method's simple daily technique (exactly one per method that has techniques). */
export function everydayTechniqueId(method: BrewMethod): string | undefined {
  return techniquesFor(method).find((x) => x.everyday)?.id;
}

/**
 * Championship / shop script for a method. Flavor words only move the pick
 * when a published recipe actually claims that cup.
 */
export function suggestedTechniqueId(
  method: BrewMethod,
  style: RoastStyleId,
  flavors: FlavorId[] = [],
  process?: ProcessId,
  gassy?: boolean,
  mode: TechniqueMode = "tuned",
): string | undefined {
  if (techniquesFor(method).length === 0) return undefined;
  if (mode === "everyday") return everydayTechniqueId(method);
  const acid = flavors.some((id) => ACID.includes(id));
  const fruit = flavors.some((id) => id === "fruity" || id === "bright" || id === "juicy");
  const heavy = flavors.some((id) => HEAVY.includes(id));
  const floral = flavors.includes("floral");
  const winey = flavors.includes("winey");
  const sweet = flavors.includes("lightSweet");

  const clogs = processClogsPaper(process);

  if (method === "switch") {
    if (style === "dark" || heavy) return "steep";
    if (gassy || winey) return "hybrid";
    if (clogs && acid) return "bull";
    if (clogs) return "steep";
    if (style === "light" && floral) return "jaafar";
    if (style === "light" && acid) return "fukahori";
    if (style === "medium") return "hold";
    return "hybrid";
  }
  if (method === "aeropress") {
    if (style === "dark" || heavy || style === "medium") return "pop";
    if (gassy && acid) return "merikanto";
    if (floral || winey) return "merikanto";
    if (sweet && !fruit) return "merikanto";
    return "stanica";
  }
  if (method === "v60") {
    if (style === "dark" || heavy) return "hoffmann";
    if (gassy || winey) return "hedrick";
    if (floral) return "peng";
    if (acid) return "kasuya-acid";
    if (sweet || style === "medium") return "kasuya-sweet";
    if (flavors.includes("clean")) return "winton";
    return "hoffmann";
  }
  if (method === "kalita") {
    if (style !== "light" || heavy) return "wave";
    if (floral || flavors.includes("clean")) return "april";
    return "mccarthy";
  }
  if (method === "chemex") return style === "dark" || heavy ? "stumptown" : "hoffmann";
  if (method === "siphon") return style === "light" && (acid || floral) && !gassy ? "bluebottle" : "sprudge";
  if (method === "batch") return style === "light" && !heavy ? "wendelboe" : "sca";
  if (method === "origami") {
    if (gassy || heavy) return "medina";
    return style === "light" && (acid || floral) ? "du" : "medina";
  }
  if (method === "orea") {
    if (clogs || floral || winey) return "hsu";
    return "wolfl";
  }
  if (method === "frenchpress") return style === "dark" || heavy ? "classic" : "hoffmann";
  if (method === "coldbrew") return style === "dark" || heavy ? "concentrate" : "rtd";
  if (method === "clever") {
    if (style === "dark" || heavy || clogs) return "steep";
    if (style === "light" && (floral || sweet)) return "gina";
    if (gassy || winey) return "steep";
    if (style === "light" && acid) return "short";
    return "steep";
  }
  if (method === "espresso") {
    if (style === "dark" || heavy) return "adaptive-dark";
    if (gassy) return "blooming";
    if (style === "medium") return "londinium";
    if (floral || winey) return "blooming";
    if (acid) return "extractamundo";
    return "adaptive-light";
  }
  return techniquesFor(method)[0]?.id;
}

export function recommendBrew(query: BrewQuery): BrewRecipe {
  const locale = query.locale ?? "en";
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
  const info = BREW_METHODS.find((m) => m.id === query.method) ?? BREW_METHODS[0];
  const base = { ...BASE[query.method][query.roastStyle] };
  const flavors = query.flavors ?? [];
  const acid = flavors.some((id) => ACID.includes(id));
  const heavy = flavors.some((id) => HEAVY.includes(id));
  const gassy = stillBlooming(query.drinkPlan, query.daysSinceRoast, query.roastStyle, query.method);
  const protocol = query.method === "cupping";
  const openKettle = query.method !== "espresso" && query.method !== "coldbrew";
  const userDose = query.coffeeG != null && Number.isFinite(query.coffeeG);
  const userRatio = query.ratio != null && Number.isFinite(query.ratio);
  const everydayMode = query.techniqueMode === "everyday";
  const tunedTech = suggestedTechniqueId(query.method, query.roastStyle, flavors, query.process, gassy);
  const suggestedTech = everydayMode ? everydayTechniqueId(query.method) : tunedTech;
  const techniqueId =
    query.technique ??
    (query.method === "switch" ? query.switchMode : undefined) ??
    suggestedTech;
  const found = techniquesFor(query.method, locale).find((t) => t.id === techniqueId);
  // Everyday keeps the coffee's own numbers: the daily technique contributes its steps and time, not a dose / ratio / temperature / grind.
  const tech =
    found && everydayMode && found.everyday
      ? {
          ...found,
          wantedC: undefined,
          startC: undefined,
          finishC: undefined,
          doseG: undefined,
          brewRatio: undefined,
          bypassRatio: undefined,
          grind: undefined,
          lockTemp: undefined,
        }
      : found;
  const suggestedMode = suggestedSwitchMode(query.roastStyle, flavors, query.process, gassy);
  const switchMode = query.method === "switch" ? ((techniqueId as SwitchMode | undefined) ?? suggestedMode) : undefined;

  let wantedC = tech?.wantedC ?? base.wantedC;
  if (!tech?.lockTemp && !protocol) {
    if (acid && openKettle) wantedC = Math.min(96, wantedC + 1);
    if (heavy && openKettle) wantedC = Math.max(85, wantedC - 2);
  }

  const boilC =
    query.kitchenAltitudeM != null && Number.isFinite(query.kitchenAltitudeM)
      ? round1(boilingPointC(query.kitchenAltitudeM))
      : undefined;

  let kettleC = wantedC;
  let cappedByBoil = false;
  if (openKettle && boilC != null) {
    const ceiling = round1(boilC - 1);
    if (wantedC > ceiling) {
      kettleC = ceiling;
      cappedByBoil = kettleC < wantedC - 0.05;
    }
  }

  /**
   * Only a kettle under the SCA 92 °C floor counts as cool — not one short of a sea-level
   * 96 card. The correction grows with the deficit instead of jumping at 92.0: one grind
   * word per ~3 °C, a little time and strength in between. Size is an estimate (Batali 2020
   * matched extraction by moving grind and time).
   */
  const deficitC = openKettle && boilC != null && !protocol ? Math.max(0, 92 - kettleC) : 0;
  const stepsN = deficitC / 3;
  const immersion = info.family === "immersion" || info.family === "hybrid" || info.family === "cupping";
  let timeS = base.timeS + Math.round(stepsN * (immersion ? 40 : 20));
  if (heavy && !protocol) timeS += 15;
  if (acid && !immersion) timeS = Math.max(base.timeS - 10, timeS - 10);

  const brewR = tech?.brewRatio ?? base.ratio;
  const bypassR = tech?.brewRatio != null ? (tech.bypassRatio ?? 0) : (base.bypassRatio ?? 0);
  const cardCup = brewR + bypassR;
  let cupRatio = userRatio ? clampRatio(query.ratio as number, query.method) : cardCup;
  if (!userRatio && deficitC > 0 && query.method !== "espresso") {
    const tighter = 1 - 0.023 * Math.min(deficitC, 4.5);
    cupRatio = Math.max(query.method === "moka" ? 7 : query.method === "phin" ? 5.5 : 13, round1(cupRatio * tighter));
  }

  const cardDoseG = tech?.doseG ?? base.doseG;
  let coffeeG = userDose
    ? clampDose(query.coffeeG as number)
    : niceDose(cardDoseG);
  let waterG: number;
  let bypassG: number | undefined;
  if (bypassR > 0) {
    const brewFrac = brewR / (brewR + bypassR);
    waterG = Math.round(coffeeG * cupRatio * brewFrac);
    bypassG = Math.round(coffeeG * cupRatio * (1 - brewFrac));
  } else {
    waterG = Math.round(coffeeG * cupRatio);
  }
  let cupG = waterG + (bypassG ?? 0);

  // Brewer size: keep the cup, brew a concentrate that fits and top up after; split the dose when even that cannot fit.
  let capacity: BrewCapacity | undefined;
  let tooMuchRounds = 0;
  if (query.brewerMl != null && query.brewerMl > 0) {
    const fit = fitToBrewer({ coffeeG, waterG, bypassG, cupG, brewerMl: query.brewerMl });
    ({ coffeeG, waterG, bypassG, cupG, capacity } = fit);
    tooMuchRounds = fit.capacity.rounds;
  }

  if (tech?.timeS != null) {
    timeS = tech.timeS + Math.round(stepsN * (immersion ? 40 : 20));
    if (heavy && !tech.lockTemp && !protocol) timeS += 15;
  }
  if (info.family === "pour") {
    timeS = Math.round(timeS * Math.pow(coffeeG / cardDoseG, 0.4));
  }

  const pourAltitude =
    info.family === "pour" || query.method === "espresso" || query.method === "moka";
  const paperBed =
    info.family === "pour" ||
    query.method === "switch" ||
    query.method === "clever" ||
    query.method === "moka" ||
    query.method === "aeropress" ||
    query.method === "espresso";
  const skipFinerOnGas = gassy && paperBed;
  let grindShift = 0;
  let grindNudgeT = 0;
  if (pourAltitude && deficitC > 0 && !skipFinerOnGas) {
    const whole = Math.min(2, Math.floor(stepsN));
    grindShift += whole;
    if (whole < 2) grindNudgeT = -0.1 * (stepsN - whole);
  }
  // Acid flavors no longer grind finer: finer raises extraction, which lowers perceived sourness.
  if (heavy) grindShift -= 1;
  // Hard / small beans: half a grind word, carried as a fractional nudge (shows only when it crosses a click).
  if (!skipFinerOnGas && (query.densityClass === "hard" || query.beanSize === "small")) {
    grindNudgeT -= HARD_BEAN_NUDGE_T;
  }
  if (query.densityClass === "soft" || query.beanSize === "large") grindShift -= 1;
  if (gassy && paperBed) grindShift -= 1;
  else if (!gassy && processClogsPaper(query.process) && query.method !== "espresso") grindShift -= 1;
  const filterMethod = query.method !== "espresso" && query.method !== "moka";
  grindShift = protocol ? 0 : Math.max(-2, Math.min(filterMethod ? 1 : 2, grindShift));
  if (bedResistsDose(query.method)) {
    const doseRel = coffeeG / cardDoseG;
    if (doseRel >= 1.45) grindShift -= 1;
    else if (doseRel <= 0.7) grindShift += 1;
    if (userRatio && cupRatio <= cardCup - 1.2) grindShift += 1;
    if (userRatio && cupRatio >= cardCup + 1.2) grindShift -= 1;
  }
  const grindBase = tech?.grind ?? base.grind;
  const grind = clampFilterGrind(query.method, shiftFiner(grindBase, grindShift));
  const grindWord = (g: Grind) => t(`grind.${g}` as MessageKey);
  const grindNote =
    grind !== grindBase
      ? t("grind.shifted", { grind: grindWord(grind), from: grindWord(grindBase) })
      : grindWord(grind);

  let kettleNote = kettleCopy(query.method, kettleC, boilC, cappedByBoil, wantedC, t);
  if (tech?.startC != null || tech?.finishC != null) {
    const bits = [
      tech.startC != null ? t("kettle.first", { c: tech.startC }) : null,
      tech.finishC != null ? t("kettle.finish", { c: tech.finishC }) : null,
    ].filter(Boolean);
    kettleNote = `${kettleNote} · ${bits.join(" · ")}`;
  }
  const { restLabel, restWhy, restWarn } = restCopy(
    query.drinkPlan,
    query.daysSinceRoast,
    query.roastStyle,
    t,
    query.method,
  );
  const ctx = {
    locale,
    method: query.method,
    coffeeG,
    waterG,
    bypassG,
    kettleC,
    timeS,
    grind,
    gassy,
    natural: processClogsPaper(query.process),
    roastStyle: query.roastStyle,
    switchMode,
    technique: tech?.id,
    startC: tech?.startC,
    finishC: tech?.finishC,
  };

  const why: string[] = [
    t("why.starts", {
      style: t(`style.${query.roastStyle}` as MessageKey),
      method: tech ? `${METHOD_NAME[query.method]} · ${tech.name}` : METHOD_NAME[query.method],
      ratio: formatRatio(cardCup),
      bypass: bypassR > 0 ? t("why.bypass") : "",
      temp: tech?.wantedC ?? base.wantedC,
      time: timeCopy(query.method, tech?.timeS ?? base.timeS, t),
    }),
  ];
  if (query.varietyName) {
    why.push(
      t("why.variety", {
        name: query.varietyName,
        density: query.densityClass
          ? t("why.densityBit", { cls: t(`density.${query.densityClass}` as MessageKey) })
          : "",
        size: query.beanSize ? t("why.sizeBit", { size: t(`size.${query.beanSize}` as MessageKey) }) : "",
      }),
    );
  }
  if (flavors.length) {
    why.push(
      `${t("why.aimed", { flavors: flavors.map((id) => t(`flavor.${id}` as MessageKey)).join(" + ") })} ${
        acid ? t("why.acid") : heavy ? t("why.heavy") : t("why.clean")
      }`,
    );
  }
  if (cappedByBoil && boilC != null) {
    why.push(t("why.capped", { boil: boilC.toFixed(1), kettle: kettleC.toFixed(1) }));
  } else if (openKettle && boilC != null) {
    why.push(t("why.clears", { boil: boilC.toFixed(1), wanted: wantedC.toFixed(0) }));
  }
  if (processClogsPaper(query.process) && query.method !== "espresso") {
    why.push(t("why.clog"));
  }
  if (gassy && query.method !== "coldbrew" && query.method !== "cupping") {
    why.push(t("why.gassyScript", { days: query.daysSinceRoast ?? 4 }));
  }
  if (tech) {
    why.push(
      `${tech.name} · ${tech.flavor}. ${tech.mechanic.replace(/[.\s]+$/, "")}. ${
        tech.id === suggestedTech
          ? t("why.suggested")
          : t("why.overrode", {
              name:
                techniquesFor(query.method, locale).find((x) => x.id === suggestedTech)?.name ?? suggestedTech ?? "",
            })
      } ${tech.blurb}`,
    );
  }
  if (userDose || userRatio) {
    why.push(
       t(bedResistsDose(query.method) ? "why.dosePour" : "why.doseImmersion", {
        coffee: coffeeG,
        ratio: round1(cupRatio),
        water: waterG,
        bypass: bypassG ? t("why.bypassBit", { g: bypassG }) : "",
      }),
    );
  }
  if (capacity?.concentrated && bypassG) {
    why.push(t("why.brewerFit", { ml: capacity.brewerMl, g: bypassG }));
  }
  why.push(restWhy);
  if (query.water && query.water !== "unknown" && query.water !== "hard") {
    why.push(t(`why.water.${query.water}` as MessageKey));
  }

  const warnings: string[] = [];
  if (tooMuchRounds > 1) warnings.push(t("warn.brewerRounds", { n: tooMuchRounds }));
  if (openKettle && boilC == null) {
    warnings.push(t("brew.warnAltitude"));
  }
  if (boilC != null && boilC < 92 && openKettle) {
    warnings.push(t("brew.warnSca", { boil: boilC.toFixed(1) }));
  }
  if (query.roastStyle === "dark" && query.method !== "espresso" && query.method !== "moka") {
    warnings.push(t("why.dark"));
  }
  if (query.method === "origami" && query.roastStyle !== "light") {
    warnings.push(t("why.origami"));
  }
  if (restWarn) warnings.push(restWarn);
  if (query.method === "espresso" && query.roastBrew === "filter" && query.roastStyle === "light") {
    warnings.push(t("warn.filterRoastEspresso"));
  }
  if (query.water === "hard" && (acid || query.roastStyle === "light") && query.method !== "coldbrew") {
    warnings.push(t("warn.hardWater"));
  }
  if (gassy && tech && GASSY_RISKY.has(tech.id)) {
    warnings.push(t("warn.gassyNoBloom", { days: query.daysSinceRoast ?? 4 }));
  }

  const sources = methodSources(query.method, query.roastStyle, openKettle);

  return {
    method: query.method,
    roastStyle: query.roastStyle,
    ratio: formatRatio(cupRatio),
    // Phin is 1:6.25 (100 g / 16 g); one decimal would turn 100 g into 101 g when a saved card is rebuilt.
    ratioN: query.method === "phin" ? Math.round(cupRatio * 100) / 100 : round1(cupRatio),
    coffeeG,
    waterG,
    bypassG,
    cupG,
    capacity,
    wantedC: round1(wantedC),
    kettleC: round1(kettleC),
    boilC,
    cappedByBoil,
    kettleNote,
    timeLabel: timeCopy(query.method, timeS, t),
    timeS,
    grind,
    grindNote,
    cardDoseG,
    restLabel,
    restWarn,
    switchMode,
    suggestedSwitchMode: query.method === "switch" ? suggestedMode : undefined,
    technique: tech?.id,
    suggestedTechnique: suggestedTech,
    everyday: everydayMode && !!tech?.everyday ? true : undefined,
    tunedTechnique: tunedTech,
    gaggiuino: tech?.gaggiuino,
    origin: recipeOrigin(query.method, tech?.id),
    grindNudgeT: protocol ? undefined : grindNudgeT || undefined,
    gassy: ctx.gassy,
    natural: ctx.natural,
    steps: tech?.steps ?? buildBrewSteps(ctx),
    why,
    sources,
    warnings,
  };
}

function methodSources(method: BrewMethod, style: RoastStyleId, openKettle: boolean): string[] {
  const out = [
    "SCA / Lockhart Golden Cup — strength and a 90–96 °C window",
    "Batali, Ristenpart & Guinard 2020, Sci. Rep. — brew T barely moved the cup once PE was matched by grind and time",
  ];
  if (method === "v60" || method === "kalita" || method === "chemex") {
    out.push("Hoffmann Ultimate V60 / Chemex adaptation — bloom, 60% pour, stir");
  }
  if (method === "v60") {
    out.push("Kasuya 4:6 WBrC 2016 · Chad Wang WBrC 2017 one-pour · Peng WBrC 2025 split-temp 96 then 80 °C");
  }
  if (method === "kalita") {
    out.push("McCarthy WBrC 2013 Kalita Wave — column, low agitation, ~3:30");
  }
  if (method === "origami" || method === "orea" || (style === "light" && (method === "v60" || method === "kalita"))) {
    out.push("WBrC 2023–26 — Light filter ~1:14–1:16, 91–96 °C (Medina Origami 2023; Wölfl OREA 2024; Peng 2025)");
  }
  if (method === "switch") {
    out.push(
      "Hoffmann Switch · Fukahori shop open-pour · Kasuya Super Hybrid · Wibawa double immersion · Bull USBC 2025 open-then-steep",
    );
  }
  if (method === "clever" || method === "frenchpress") {
    out.push("Hoffmann Switch daily driver / Ultimate French Press; Liang et al. 2021 — immersion yield ~21% when time is free");
  }
  if (method === "aeropress") {
    out.push(
      "WAC 2024 Stanica inverted 96 °C + bypass · WAC 2025 Pop 84 °C + 50 °C bypass · Merikanto 2021 80 °C inverted · van Bunnik 2019 fast concentrate",
    );
  }
  if (method === "orea") {
    out.push("Wölfl WBrC 2024 OREA V4 17 g / 270 g · Hsu WBrC 2022 cool 70 °C then 95 °C pulses");
  }
  if (method === "origami") {
    out.push("Medina WBrC 2023 five pulses 91 °C · Jia-Ning Du WBrC 2019 three pours, no bloom, 94 °C");
  }
  if (method === "coldbrew") out.push("Hoffmann cold brew — ~75 g / 1 L, fridge ~12 h, medium-fine; CCC 1:8 concentrate + dilute");
  if (method === "moka") out.push("Hoffmann moka: hot fill to the valve, no tamp, off at first blonde");
  if (method === "espresso") {
    out.push(
      "SproFiler / Gaggiuino community profiles — Adaptive Light/Dark, Blooming, Extractamundo Dos!, Londinium, Low High Low, Stock 9 Bar, Filter 2.1 · WBC Light cluster still ~1:2–1:2.5",
    );
  }
  if (method === "cupping") out.push("SCA cupping protocol — 8.25 g / 150 g, 93 °C, 4 min");
  if (method === "siphon") {
    out.push("Sprudge siphon guide — 35 g / 560 g, ~93 °C, ~3:30 · Blue Bottle café siphon (via Gota) 24 g / 300 g, 90 °C · HCG siphon 375–800 µm");
  }
  if (method === "phin") {
    out.push("Coava phin — 16 g / 100 g, 202–205 °F, 30 g at 0:00, to 100 g at 0:45, first drip 2:00–2:30, done 5:00–6:00 (https://coavacoffee.com/brew-methods/phin)");
  }
  if (method === "batch") {
    out.push("SCA Golden Cup / certified brewer — 55 g/L, 92–96 °C, 4–8 min · Rao Batch Brew Basics · Wendelboe filter machine 65 g/L");
  }
  if (method === "v60") out.push("Winton WBrC 2021 five pours 93 then 88 °C · Hoffmann Better 1-Cup V60 (Hario, 2023)");
  if (method === "switch") out.push("Jaafar WBrC 2026 (round one) — open 100 g, close at 1:00, open at 2:00, 92 °C");
  if (method === "aeropress") out.push("Little WAC 2022 — 18 g, 94 g at 92 °C, 150 g bypass at 90 °C (aeropress.com WAC recipes)");
  if (method === "kalita") out.push("April / Patrik Rolf 13 g / 200 g, 94 °C · Wendelboe 65 g/L pour-over");
  if (method === "chemex") out.push("Stumptown Chemex 42 g / 700 g, ~96 °C, ~4:00");
  if (method === "frenchpress") out.push("Wendelboe French press 65–70 g/L, boiling, settle 1–5 min");
  if (method === "coldbrew") out.push("Kyoto / slow drip — ~1 drop / 2 s, 5 h+ (Hario Water Dripper)");
  if (method === "espresso") out.push("Rao allongé — 1:4–1:6, 8–9 bar, 4–4.5 ml/s, no pre-infusion (Decent docs)");
  if (openKettle) {
    out.push("T_boil ≈ 100 − h/300 °C (ISA + Antoine). Under a 92 °C kettle Kaffe nudges grind, time and strength a little per °C — an estimate, not a paper");
  }
  return out;
}

function kettleCopy(
  method: BrewMethod,
  kettleC: number,
  boilC: number | undefined,
  capped: boolean,
  wantedC: number,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): string {
  if (method === "espresso") return t("kettle.espresso");
  if (method === "coldbrew") return t("kettle.cold");
  if (method === "moka") {
    if (boilC == null) return t("kettle.mokaWanted", { wanted: wantedC.toFixed(0) });
    if (capped) return t("kettle.mokaBoil", { boil: boilC.toFixed(1) });
    return t("kettle.mokaKettle", { kettle: kettleC.toFixed(0) });
  }
  if (boilC == null) return t("kettle.setAlt", { wanted: wantedC.toFixed(0) });
  if (capped) return t("kettle.rolling", { boil: boilC.toFixed(1), wanted: wantedC.toFixed(0) });
  if (wantedC >= boilC - 1.2) return t("kettle.pourBoil", { boil: boilC.toFixed(1) });
  return t("kettle.offBoil", { kettle: kettleC.toFixed(0), boil: boilC.toFixed(1) });
}

export function stillBlooming(plan: DrinkPlan, days: number, style: RoastStyleId, method?: BrewMethod): boolean {
  if (plan === "rtd") return days <= 1;
  return days <= restWindows(style, method).gas;
}

/**
 * Days a Rest roast stays gassy / good / ageing. Espresso pressure pushes CO₂ through the
 * puck, so shots want longer rest than filter (craft: KL, Rao, café practice — no paper
 * gives these day counts).
 */
export function restWindows(
  style: RoastStyleId,
  method?: BrewMethod,
): { gas: number; good: number; aging: number } {
  const shot = method === "espresso";
  if (style === "light") return shot ? { gas: 14, good: 30, aging: 45 } : { gas: 10, good: 21, aging: 35 };
  if (style === "medium") return shot ? { gas: 8, good: 21, aging: 32 } : { gas: 6, good: 16, aging: 28 };
  return shot ? { gas: 4, good: 14, aging: 21 } : { gas: 3, good: 10, aging: 18 };
}

function restCopy(
  plan: DrinkPlan,
  days: number,
  style: RoastStyleId,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string = (key, vars) =>
    translate("en", key, vars),
  method?: BrewMethod,
): { restLabel: string; restWhy: string; restWarn?: string } {
  if (plan === "rtd") {
    if (days <= 3) {
      return {
        restLabel: t("rest.rtdWindow", { days }),
        restWhy: t("restWhy.rtdWindow"),
      };
    }
    return {
      restLabel: t("rest.rtdPast", { days }),
      restWhy: t("restWhy.rtdPast"),
      restWarn: t("rest.rtdWarn"),
    };
  }
  const w = restWindows(style, method);
  if (days <= 2) {
    return {
      restLabel: t("rest.degassing", { days }),
      restWhy: t("restWhy.degassing"),
      restWarn: days <= 1 ? t("rest.gasWarn") : undefined,
    };
  }
  if (days <= w.gas) {
    return {
      restLabel: t("rest.bloomingGood", { days }),
      restWhy: t("restWhy.bloomingGood"),
    };
  }
  if (days <= w.good) {
    return {
      restLabel: t("rest.stillGood", { days }),
      restWhy: t("restWhy.stillGood", { good: w.good }),
    };
  }
  if (days <= w.aging) {
    return {
      restLabel: t("rest.aging", { days }),
      restWhy: t("restWhy.aging"),
    };
  }
  return {
    restLabel: t("rest.fading", { days }),
    restWhy: t("restWhy.fading"),
    restWarn: t("rest.fadeWarn"),
  };
}

/** Water a spent bed keeps, g per g coffee (Liang 2021 ≈ 2.5 drained; ~2 is the café rule). */
export const BED_RETAINS_G_PER_G = 2;

/** What ends up in the cup for a given dose: poured water (+ bypass) minus what the grounds keep. A shot is weighed as-is. */
export function drinkG(method: BrewMethod, coffeeG: number, cupRatio: number): number {
  const poured = coffeeG * cupRatio;
  return method === "espresso" ? poured : Math.max(0, poured - BED_RETAINS_G_PER_G * coffeeG);
}

/** Dose that lands `cupG` in the cup at this ratio. Inverse of `drinkG`. */
export function doseForCup(method: BrewMethod, cupG: number, cupRatio: number): number {
  const perGram = method === "espresso" ? cupRatio : cupRatio - BED_RETAINS_G_PER_G;
  if (!(cupG > 0) || !(perGram > 0)) return clampDose(5);
  return clampDose(cupG / perGram);
}

export function clampDose(n: number): number {
  return Math.max(5, Math.min(80, Math.round(n * 4) / 4));
}

export function clampRatio(n: number, method: BrewMethod): number {
  if (method === "espresso") return Math.max(1.5, Math.min(18, round1(n)));
  if (method === "moka") return Math.max(6, Math.min(14, round1(n)));
  if (method === "phin") return Math.max(4, Math.min(10, Math.round(n * 100) / 100));
  if (method === "coldbrew") return Math.max(6, Math.min(18, round1(n)));
  if (method === "aeropress") return Math.max(7, Math.min(18, round1(n)));
  return Math.max(10, Math.min(22, round1(n)));
}

/** Half a grind word as a share of a method band (grinders.ts GRIND_STEP_T / 2). Kaffe heuristic. */
const HARD_BEAN_NUDGE_T = 0.07;

function shiftFiner(grind: Grind, steps: number): Grind {
  const i = Math.min(GRINDS.length - 1, Math.max(0, GRINDS.indexOf(grind) + steps));
  return GRINDS[i];
}

/** HCG method bands already encode espresso vs V60. Filter cards stop at medium-fine. */
function clampFilterGrind(method: BrewMethod, grind: Grind): Grind {
  if (method === "espresso" || method === "moka") return grind;
  if (grind === "fine") return "medium-fine";
  return grind;
}

function formatRatio(ratio: number): string {
  const rounded = round1(ratio);
  return Number.isInteger(rounded) ? `1:${rounded}` : `1:${rounded.toFixed(1)}`;
}

function timeCopy(
  method: BrewMethod,
  sec: number,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): string {
  if (method === "espresso") return t("time.espresso", { s: Math.round(sec) });
  if (method === "moka") return t("time.moka", { t: formatBrewTime(sec) });
  if (method === "coldbrew") return t("time.cold", { h: Math.round(sec / 3600) });
  return formatBrewTime(sec);
}

function niceDose(n: number): number {
  return Number.isInteger(n) ? n : Math.round(n * 4) / 4;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function attachKeyOf(attach: BrewAttach): string {
  if (attach.kind === "library") return `library:${attach.id}`;
  if (attach.kind === "kpro") return `kpro:${attach.snapshot.label}`;
  return attach.kind;
}
