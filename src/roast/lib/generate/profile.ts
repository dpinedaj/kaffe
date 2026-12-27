import { expandCurve, formatClock, levelToTemp, lightDoseRef, rebuildFromAnchors, rorSeries, thermalDose, timeAtValue, valueAtTime } from "../curve";
import { flavorById, originById, varietyById, STYLES } from "../../../shared/lib/knowledge";
import { encodeKpro, parseKpro, type CurveData, type KproProfile, type Point } from "../../../shared/lib/kpro";
import { BASELINE_KPRO } from "../template";
import { brewCode, classifyDensity, curveName, drinkPlanOf, isAutoDensity, isRtd, originCode, processCode, resolveDensityGL, roastLevelOf, styleCode, varietyCode, type RoastIntent } from "../../../shared/lib/roastIntent";
import { Adjustment, GeneratedRoast } from "./types";
import { HEAVY_FLAVORS, VOLATILE_FLAVORS, add, densityAdjustment, flavorAdjustment, flavorMass, inferAdjustmentFromAnchors, inferFlavorsFromAdjustment, moistureAdjustment, originAdjustment, varietyAdjustment } from "./adjust";
import { resolveZones, zoneFields } from "./zones";
import { buildOfficialFanCurve } from "./fan";
import { DEV_ROR_FLOOR, LIGHT_DOSE_CAP, MAX_AUTO_LEVEL, MEDIUM_DROP_CAP_C, MIN_LIGHT_DEVELOPMENT_S, YELLOW_TEMP, clamp, clampFirstCrackTemp, durationPlan, estimateFirstCrackTemp, minDesiredRor, minDevForStyle, pickRoastFamilyFromTotal, resolveDropLevel } from "./plan";
import { LIGHT_HEAVY_DOSE_CAP, LightCapState, MIN_DROP_GAP_C, applyTempMorph, buildLightCapped, buildRoastCurve, fitAnchorsToPlan, measurePhases } from "./build";

const KPRO_SHORT_MAX = 17;

function fileSlug(name: string): string {
  // Accents become plain letters ("Etiopía" → "Etiopia") rather than vanishing; anything else outside the set goes.
  const s = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, "_").replace(/[^A-Za-z0-9._+-]/g, "");
  return (s || "Kaffe").slice(0, 120);
}

/** Nano `profile_short_name` is 17 characters. Pack brew-process-level-lot, RTD if on. */
export function kproShortName(intent: RoastIntent): string {
  const lv = String(Math.round(roastLevelOf(intent) * 10));
  const origin = originCode(intent);
  const vari = varietyCode(intent);
  const head = `${brewCode(intent.brew)}-${processCode(intent.process)}-${styleCode(intent.roastStyle)}${lv}`;
  const tail = isRtd(intent) ? "RTD" : vari;
  const parts = tail ? [head, origin, tail] : [head, origin];
  return parts.join("-").slice(0, KPRO_SHORT_MAX);
}

export function generateProfile(intent: RoastIntent): GeneratedRoast {
  const origin = originById(intent.originId);
  const variety = varietyById(intent.varietyId);
  const style = STYLES.find((s) => s.id === intent.roastStyle) ?? STYLES[0];
  const resolvedDensityGL = resolveDensityGL(intent, origin, variety);
  const originAdj = originAdjustment(intent.process, intent.brew);
  const varietyAdj = varietyAdjustment(variety);
  const moistureAdj = moistureAdjustment(intent.moisture);
  const densityAdj = densityAdjustment(resolvedDensityGL);
  const beanAdj = add(add(add(originAdj, varietyAdj), moistureAdj), densityAdj);
  const base = parseKpro(BASELINE_KPRO, "baseline.kpro");
  let flavorAdj = flavorAdjustment(intent.flavors);
  let total = add(beanAdj, flavorAdj);

  const styleLevel = intent.autoLevel ? style.level : intent.level;
  const estimatedFc = estimateFirstCrackTemp(intent, total, resolvedDensityGL);
  const requestedFc =
    intent.expectFc != null && Number.isFinite(intent.expectFc)
      ? clamp(intent.expectFc, 185, 222)
      : estimatedFc;
  const resolved = resolveDropLevel(base.roastLevels, styleLevel);
  let level = resolved.level;
  let endTemp = resolved.dropTemp;
  const measuredFc = intent.expectFc != null && Number.isFinite(intent.expectFc);
  if (intent.roastStyle === "light" && intent.autoLevel && measuredFc && !(intent.manualAnchors && intent.manualAnchors.length >= 3)) {
    // A measured crack close to the drop leaves no development: raise the level (drop °C) to FC + 2.5.
    while (endTemp < requestedFc + MIN_DROP_GAP_C && level < base.roastLevels.length - 1) {
      level = Math.round((level + 0.1) * 10) / 10;
      endTemp = levelToTemp(base.roastLevels, level) ?? endTemp;
    }
  }
  const manualCurve = Boolean(intent.manualAnchors && intent.manualAnchors.length >= 3);
  let baseEndTemp = endTemp; // drop of the flavor-free plan (differs from endTemp when heavy goals lift crack)
  if (intent.roastStyle !== "light" && intent.autoLevel && !manualCurve) {
    // Medium/dark: a drop too close to crack cannot hold both the style's minimum development and
    // the RoR floor, so raise the drop (level follows) rather than cut development (KAF-17).
    const needGap = (DEV_ROR_FLOOR * minDevForStyle(intent.roastStyle)) / 60;
    const raise = (fc: number, gap: number) => {
      let lv = level;
      let t = endTemp;
      while (t < fc + gap && lv < MAX_AUTO_LEVEL) {
        const nl = Math.round((lv + 0.1) * 10) / 10;
        const nt = levelToTemp(base.roastLevels, nl) ?? t;
        if (intent.roastStyle === "medium" && nt > MEDIUM_DROP_CAP_C) break;
        lv = nl;
        t = nt;
      }
      return { lv, t };
    };
    // Heavy goals lift crack; keep the flavor-free plan's drop-to-crack gap so their development
    // is never shorter than the baseline's (docs §8), as light does with its baseline.
    const baseFc = measuredFc ? requestedFc : estimateFirstCrackTemp(intent, beanAdj, resolvedDensityGL);
    const baseDrop = raise(baseFc, needGap);
    const gap = requestedFc > baseFc + 0.01 ? Math.max(needGap, baseDrop.t - baseFc) : needGap;
    baseEndTemp = baseDrop.t;
    const r = raise(requestedFc, gap);
    level = r.lv;
    endTemp = r.t;
  }

  /**
   * Moisture and density already set the drying / Maillard slopes through k_bean, so
   * their second-count offsets must not be added again when timing the phases. They
   * still move preheat and fan.
   */
  const slopeOnly = (adj: Adjustment): Adjustment => ({
    ...adj,
    dryingS: adj.dryingS - moistureAdj.dryingS - densityAdj.dryingS,
    midS: adj.midS - moistureAdj.midS - densityAdj.midS,
    developmentS: adj.developmentS - moistureAdj.developmentS - densityAdj.developmentS,
  });
  const beanPlan = durationPlan(
    { ...intent, flavors: [], expectFc: undefined },
    variety,
    slopeOnly(beanAdj),
    resolvedDensityGL,
    endTemp,
  );
  const startV = base.roast.anchors[0]?.v ?? 48.8;
  const beanFc = clampFirstCrackTemp(beanPlan.fcTemp, endTemp, "estimate");
  const isManual = manualCurve;
  const beanAnchors: Point[] = !isManual
    ? []
    : intent.roastStyle === "light"
      ? buildLightCapped(startV, beanPlan, beanFc, base.roastLevels, level, { lockLevel: true }).build.curve.anchors
      : fitAnchorsToPlan(applyTempMorph(base.roast.anchors, beanAdj.fcTemp), beanPlan, beanPlan.fcTemp, endTemp);

  let devRef: { devS: number; flavorDevS: number } | undefined;
  if (intent.roastStyle !== "light" && !manualCurve && intent.flavors.length > 0) {
    // Flavors move development relative to the flavor-free plan (volatile shorter, heavy longer),
    // inside the RoR floor and the style minimum, as light does (docs §8).
    const basePlan = durationPlan(
      { ...intent, flavors: [], expectFc: measuredFc ? requestedFc : undefined },
      variety,
      slopeOnly(beanAdj),
      resolvedDensityGL,
      baseEndTemp,
    );
    devRef = { devS: basePlan.endS - basePlan.fcS, flavorDevS: flavorAdj.developmentS * 0.35 };
  }
  const plan = durationPlan(
    intent.expectFc != null && Number.isFinite(intent.expectFc)
      ? { ...intent, expectFc: requestedFc }
      : { ...intent, expectFc: undefined },
    variety,
    slopeOnly(total),
    resolvedDensityGL,
    endTemp,
    devRef,
  );
  const autoFirstCrackTemp = clampFirstCrackTemp(estimatedFc, endTemp, "estimate");
  let firstCrackTemp = clampFirstCrackTemp(
    requestedFc,
    endTemp,
    intent.expectFc != null && Number.isFinite(intent.expectFc) ? "measured" : "estimate",
  );

  let heavyGoal = false;
  let roastAnchors: Point[];
  let roast: CurveData;
  if (intent.manualAnchors && intent.manualAnchors.length >= 3) {
    roastAnchors = intent.manualAnchors.map((p) => ({ t: p.t, v: p.v }));
    flavorAdj = inferAdjustmentFromAnchors(roastAnchors, beanAnchors, beanPlan.fcTemp);
    total = add(beanAdj, flavorAdj);
    {
      // The drop is the anchor before the ~2 °C tail (not the tail end): read it from there.
      const n = roastAnchors.length;
      const lastV = roastAnchors[n - 1]?.v ?? endTemp;
      const prevV = roastAnchors[n - 2]?.v ?? lastV;
      endTemp = n >= 4 && lastV - prevV >= 0 && lastV - prevV <= 3.5 ? prevV : lastV;
    }
    // Keep the generated Bézier spans the user did not touch; only spans next to a moved anchor
    // are rebuilt (monotone cubic).
    const auto = generateProfile({ ...intent, manualAnchors: undefined }).profile.roast;
    const same = (p: Point, q: Point) => Math.abs(p.t - q.t) < 0.05 && Math.abs(p.v - q.v) < 0.05;
    const rebuilt = rebuildFromAnchors(roastAnchors);
    roast = {
      anchors: rebuilt.anchors,
      segments: rebuilt.segments.map((seg) => {
        const j = auto.segments.findIndex((a) => same(a.start, seg.start) && same(a.end, seg.end));
        return j >= 0 ? auto.segments[j] : seg;
      }),
    };
  } else if (intent.roastStyle === "light") {
    // Flavor-free baseline first (same bean, process, style, brew), then the flavored plan from the
    // same steepening / development state, so flavor deltas stay relative to the baseline.
    const flavorFree = intent.flavors.length === 0;
    let seed: LightCapState | undefined;
    let flavoredPlan = plan;
    if (!flavorFree) {
      const baseIntent = { ...intent, flavors: [], expectFc: measuredFc ? requestedFc : undefined };
      const basePlan = durationPlan(baseIntent, variety, slopeOnly(beanAdj), resolvedDensityGL, endTemp);
      const baseFc = measuredFc ? clampFirstCrackTemp(requestedFc, endTemp, "measured") : clampFirstCrackTemp(basePlan.fcTemp, endTemp, "estimate");
      seed = buildLightCapped(startV, basePlan, baseFc, base.roastLevels, level, { lockLevel: !intent.autoLevel }).state;
      // Flavors move development in seconds relative to the baseline, never past it (docs §8; light
      // is designed by RoR, so heavy goals can only match the baseline, volatile ones shorten it).
      const baseDev = basePlan.endS - basePlan.fcS;
      const dev = clamp(baseDev + flavorAdj.developmentS * 0.35, Math.min(baseDev, MIN_LIGHT_DEVELOPMENT_S), baseDev);
      flavoredPlan = { ...plan, endS: plan.fcS + dev, dtr: dev / (plan.fcS + dev) };
    }
    heavyGoal = flavorMass(intent, HEAVY_FLAVORS) > 0.05;
    const capped = buildLightCapped(startV, flavoredPlan, firstCrackTemp, base.roastLevels, level, {
      seed,
      capX: heavyGoal ? LIGHT_HEAVY_DOSE_CAP : LIGHT_DOSE_CAP,
      lockLevel: !intent.autoLevel,
      follow: !flavorFree,
    });
    if (capped.dropTemp !== endTemp) {
      endTemp = capped.dropTemp;
      level = capped.level;
    }
    roast = capped.build.curve;
    roastAnchors = roast.anchors;
  } else {
    roast = buildRoastCurve(startV, plan, firstCrackTemp, endTemp).curve;
    roastAnchors = roast.anchors;
  }
  const roastPoly = expandCurve(roast);
  const densitySource = isAutoDensity(intent) ? "altitude" : "measured";
  const densityClass = classifyDensity(resolvedDensityGL);
  const totalTime = timeAtValue(roastPoly, endTemp) ?? roastAnchors[roastAnchors.length - 1].t;
  const firstCrackTime = timeAtValue(roastPoly, firstCrackTemp) ?? totalTime * 0.86;
  const rorPoly = rorSeries(roastPoly);
  const zones = resolveZones(intent, firstCrackTime, totalTime, rorPoly, densityClass, endTemp, firstCrackTemp);
  const dryEndTime = timeAtValue(roastPoly, YELLOW_TEMP) ?? firstCrackTime * 0.35;
  const roastEndT = roastAnchors[roastAnchors.length - 1]?.t ?? totalTime;
  const crackFrom = Math.max(roastPoly[0]?.t ?? 0, firstCrackTime - 30);
  const crackTo = Math.min(totalTime, firstCrackTime + 30);
  const crackRise = (valueAtTime(roastPoly, crackTo) ?? 0) - (valueAtTime(roastPoly, crackFrom) ?? 0);
  const crackRor = crackTo > crackFrom ? (crackRise / (crackTo - crackFrom)) * 60 : undefined;
  const fan = buildOfficialFanCurve({
    totalTime: Math.max(totalTime, roastEndT),
    firstCrackTime,
    dryTime: dryEndTime,
    rpmOffset: total.fanRpm,
    beanSize: variety.beanSize,
    roastStyle: intent.roastStyle,
    drinkPlan: drinkPlanOf(intent),
    process: intent.process,
    brew: intent.brew,
    moisture: intent.moisture,
    densityGL: resolvedDensityGL,
    volatileWeight: flavorMass(intent, VOLATILE_FLAVORS),
    heavyWeight: flavorMass(intent, HEAVY_FLAVORS),
    crackRor,
  });
  const dose = thermalDose(roastPoly, totalTime);
  const dtr = totalTime > 0 ? Math.max(0.08, (totalTime - firstCrackTime) / totalTime) : 0.14;
  const phases = measurePhases(roastPoly, firstCrackTemp, endTemp);
  const preheatPower = Math.round(Math.max(700, Math.min(1400, 820 + total.preheatW)));
  const inferredFlavors = intent.manualAnchors ? inferFlavorsFromAdjustment(flavorAdj) : intent.flavors;

  const displayName = intent.name?.trim() || curveName(intent);
  const shortName = (intent.name?.trim() ? fileSlug(intent.name) : kproShortName(intent)).slice(0, 17);
  const flavorsLabel = intent.flavors.map((f) => flavorById(f.id).name).join(" + ") || "bean default";
  const description = [
    `${origin.name} · ${variety.name} · ${intent.process} · ${intent.altitudeM}m${
      intent.moisture != null ? ` · ${intent.moisture}% H₂O` : ""
    } · ${Math.round(resolvedDensityGL)} g/L · ${intent.brew} · ${intent.roastStyle}`,
    `Flavor: ${flavorsLabel}`,
    isRtd(intent)
      ? "Cup: RTD — brew 1–3 days. RoR step after Maillard and +boost through first crack to drive CO₂ out in the roast (KL core RTD / Fnq). Flavour drops hard around day 4."
      : "Cup: Rest — peak 3–5 days after roast. No into-crack +boost; CO₂ degasses in the bag, not in the machine (KL core Rest).",
    `Plan: level ${level.toFixed(1)} · DTR ${(dtr * 100).toFixed(1)} % (for "Dial in using DTR") · FC ~${formatClock(firstCrackTime)} at ${firstCrackTemp.toFixed(1)} °C · end ~${formatClock(totalTime)}.`,
    `Generated by Kaffe for Nano 7.`,
  ].join("\n");

  const profile: KproProfile = {
    ...base,
    name: shortName,
    fileName: `${fileSlug(displayName)}.kpro`,
    designer: "Kaffe",
    description,
    roast,
    fan,
    raw: {
      ...base.raw,
      profile_short_name: shortName,
      profile_designer: "Kaffe",
      recommended_level: level.toFixed(1),
      preheat_power: preheatPower.toFixed(1),
      roast_required_power: String(Math.max(preheatPower, 1100)),
      expect_fc: firstCrackTemp.toFixed(1),
      expect_colrchange: YELLOW_TEMP.toFixed(1),
      roast_min_desired_rate_of_rise: minDesiredRor(rorPoly, (roastPoly[0]?.t ?? 7) + 20, totalTime).toFixed(1),
      ...zoneFields(zones),
    },
  };

  return {
    profile,
    kproText: encodeKpro(profile),
    breakdown: { origin: originAdj, variety: varietyAdj, moisture: moistureAdj, density: densityAdj, flavor: flavorAdj, total },
    firstCrackTemp,
    autoFirstCrackTemp,
    firstCrackTime,
    totalTime,
    dtr,
    thermalDose: dose,
    doseRatio: dose / lightDoseRef(),
    doseCapMet: intent.roastStyle !== "light" || dose <= LIGHT_DOSE_CAP * lightDoseRef() + 1e-6,
    doseHeavyGoal: heavyGoal,
    devShortened: intent.roastStyle !== "light" && !isManual && phases.devTime < minDevForStyle(intent.roastStyle) - 0.5,
    dryTime: phases.dryTime,
    mailTime: phases.mailTime,
    devTime: phases.devTime,
    drySlope: phases.drySlope,
    mailSlope: phases.mailSlope,
    devSlope: phases.devSlope,
    preheatPower,
    roastPoly,
    rorPoly,
    fanPoly: expandCurve(fan),
    curveName: displayName,
    inferredFlavors,
    manual: Boolean(intent.manualAnchors?.length),
    densityClass,
    densitySource,
    resolvedDensityGL,
    zones,
    family: pickRoastFamilyFromTotal(totalTime),
  };
}

export function downloadText(filename: string, text: string, type = "text/plain"): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function signed(n: number, unit: string, digits = 0): string {
  const v = Number(n.toFixed(digits));
  const abs = Math.abs(v);
  const shown = digits === 0 ? String(Math.round(abs)) : abs.toFixed(digits);
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${shown}${unit}`;
}
