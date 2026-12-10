import { formatClock, sampleAtTime } from "../curve";
import { type DensityClass } from "../../../shared/lib/knowledge";
import { type Point } from "../../../shared/lib/kpro";
import { type ZoneId, type ZoneIntent, type ZoneRole, type ZoneSet } from "../../../shared/lib/roastTypes";
import { isRtd, type RoastIntent } from "../../../shared/lib/roastIntent";
import { HEAVY_FLAVORS, VOLATILE_FLAVORS, flavorMass } from "./adjust";
import { FC_BELOW_DROP_C } from "./plan";

export const ZONE_IDS: ZoneId[] = ["zone1", "zone2", "zone3"];

export const ZONE_SLOT_META: Record<ZoneId, { title: string; defaultRole: ZoneRole }> = {
  zone1: { title: "Zone 1 · early", defaultRole: "drying" },
  zone2: { title: "Zone 2 · into crack", defaultRole: "into-fc" },
  zone3: { title: "Zone 3 · after crack", defaultRole: "after-fc" },
};

export const ZONE_ROLE_META: Record<ZoneRole, { label: string; hint: string }> = {
  drying: {
    label: "Drying stall",
    hint: "Endothermic water loss. Extra RoR so the front does not stall before yellow.",
  },
  maillard: {
    label: "Maillard / color change",
    hint: "Color-change dip. Hold RoR so sugars brown without baking.",
  },
  "into-fc": {
    label: "Into first crack",
    hint: "Optional. Rao: enter crack already decelerating. Kaffe does not auto-add this.",
  },
  "after-fc": {
    label: "Flick brake",
    hint: "Negative boost that finishes before first crack (Kaffelogic guidance) so the run-up does not flick. Use only if the roast runs away.",
  },
};

export function offZone(role?: ZoneRole): ZoneIntent {
  return { enabled: false, startS: 0, endS: 0, boost: 0, kp: 1, kd: 1, role };
}

function clampBoost(n: number, lo: number, hi: number): number {
  return Math.round(Math.max(lo, Math.min(hi, n)) * 2) / 2;
}

export function zoneTemplate(role: ZoneRole, firstCrackTime: number, totalTime: number, boost?: number): ZoneIntent {
  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  if (role === "drying") {
    return { enabled: true, startS: 60, endS: Math.round(Math.min(150, fc - 45)), boost: boost ?? 2, kp: 1, kd: 1, role };
  }
  if (role === "maillard") {
    return { enabled: true, startS: 150, endS: Math.round(Math.max(165, fc - 28)), boost: boost ?? 2, kp: 1, kd: 1, role };
  }
  if (role === "into-fc") {
    return {
      enabled: true,
      startS: Math.round(Math.max(90, fc - 20)),
      endS: Math.round(Math.min(end, fc)),
      boost: boost ?? 3,
      kp: 1,
      kd: 1,
      role,
    };
  }
  const b = boost ?? -3;
  if (b < 0) {
    /**
     * Kaffelogic: finish any negative boost before first crack. The crack itself is
     * endothermic, so a brake running through it can crash RoR. Damp the run-up instead.
     */
    const brakeEnd = Math.round(Math.max(60, fc - 3));
    return {
      enabled: true,
      startS: Math.round(Math.max(45, fc - 45)),
      endS: brakeEnd,
      boost: b,
      kp: 1,
      kd: 1,
      role,
    };
  }
  const afterStart = Math.round(Math.max(fc + 12, Math.min(end - 12, fc + 15)));
  return {
    enabled: true,
    startS: afterStart,
    endS: Math.round(Math.max(afterStart + 12, end)),
    boost: b,
    kp: 1,
    kd: 1,
    role,
  };
}

function levelHeadroomC(dropTemp: number | undefined, fcTemp: number | undefined): number | null {
  if (dropTemp == null || fcTemp == null || !Number.isFinite(dropTemp) || !Number.isFinite(fcTemp)) return null;
  return dropTemp - fcTemp;
}

/**
 * Infer boosts from bean physics + flavor + the design RoR — not a blanket FC lift.
 *
 * KL (Chris Hilder): a boost is °C/min added to RoR-error to pre-empt endotherm/exotherm.
 * Official Nordic uses a short +3 into crack; Kaffe does not copy that on Rest. Nano logs
 * showed it raising crack temperature. Rao: enter crack already decelerating; do not slam
 * heat at FC. Rest may still add drying / Maillard +boost, and −boost after crack if the
 * design RoR is still hot. You can add an into-crack zone by hand.
 *
 * RTD (KL core / Fnq): a RoR step after drying–Maillard plus sustained energy through
 * first crack (“T through FC”) to force CO₂ out so the cup is drinkable in 1–3 days.
 * Rest profiles do not drive through crack — CO₂ stays in the seed and the cup
 * peaks after 3–5 days of degassing.
 */
export function suggestedZones(
  firstCrackTime: number,
  totalTime: number,
  intent: RoastIntent,
  rorPoly: Point[] = [],
  densityClass: DensityClass = "medium",
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  if (isRtd(intent)) return suggestedRtdZones(firstCrackTime, totalTime, intent, densityClass, dropTemp, fcTemp);

  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  const moisture = intent.moisture;
  const volatile = flavorMass(intent, VOLATILE_FLAVORS);
  const heavy = flavorMass(intent, HEAVY_FLAVORS);
  const rorFc = sampleAtTime(rorPoly, fc) ?? 10;

  let dryScore = 0;
  if (moisture != null && moisture >= 12.5) dryScore += 3;
  else if (moisture != null && moisture >= 12) dryScore += 1.5;
  if (densityClass === "hard" && (intent.process === "natural" || intent.process === "anaerobic")) dryScore += 1;
  const zone1Dry =
    dryScore >= 2
      ? {
          ...zoneTemplate("drying", fc, end, clampBoost(2 + ((moisture ?? 11) - 11) * 0.5, 2, 4)),
          reason:
            moisture != null && moisture >= 12
              ? `Wet green (${moisture}%). Extra RoR while water leaves so drying does not stall.`
              : "Dense natural/anaerobic lot. Extra RoR through the wet front.",
          reasonKey: moisture != null && moisture >= 12 ? "zoneWhy.dryWet" : "zoneWhy.dryDense",
          reasonVars: { m: moisture ?? 11 },
        }
      : null;

  let mailScore = 0;
  if (intent.process === "honey") mailScore += 2;
  if (heavy >= 0.6) mailScore += 2;
  if (intent.roastStyle === "medium" && heavy >= 0.4) mailScore += 1;
  const zone1Mail =
    !zone1Dry && mailScore >= 2
      ? {
          ...zoneTemplate("maillard", fc, end, 2),
          reason:
            heavy >= 0.6
              ? "Body / deep-sweet goal. Hold RoR through color change so sugars brown without a stall."
              : "Honey process. Color-change dip — a small +boost keeps Maillard moving.",
          reasonKey: heavy >= 0.6 ? "zoneWhy.mailBody" : "zoneWhy.mailHoney",
        }
      : null;

  const zone2 = offZone("into-fc");

  let afterScore = 0;
  if (intent.roastStyle === "dark") afterScore += 2;
  if (intent.brew === "espresso") afterScore += 1.5;
  if (heavy >= 0.6) afterScore += 1.5;
  if (rorFc > 13) afterScore += 2;
  if (intent.process === "natural" && (intent.roastStyle === "dark" || intent.brew === "espresso")) afterScore += 1;
  if (intent.roastStyle === "light" || volatile >= 0.8) afterScore -= 3;
  let afterBoost = -2;
  if (intent.roastStyle === "dark") afterBoost -= 1;
  if (intent.brew === "espresso") afterBoost -= 1;
  if (rorFc > 14) afterBoost -= 2;
  const zone3 =
    afterScore >= 3
      ? {
          ...zoneTemplate("after-fc", fc, end, clampBoost(afterBoost, -6, -2)),
          reason: [
            intent.roastStyle === "dark" ? "Dark finish" : null,
            intent.brew === "espresso" ? "espresso" : null,
            heavy >= 0.6 ? "body/sweetness" : null,
            rorFc > 13 ? `hot design RoR ${rorFc.toFixed(1)} °C/min at crack` : null,
          ]
            .filter(Boolean)
            .join(", ")
            .replace(/^./, (c) => c.toUpperCase()) +
            ". Negative boost that ends just before first crack, so a hot run-up does not flick — Kaffelogic says to finish negative boosts before crack onset.",
          reasonKey: "zoneWhy.brake",
          reasonVars: { ror: rorFc.toFixed(1) },
        }
      : offZone("after-fc");

  return {
    zone1: zone1Dry ?? zone1Mail ?? offZone("drying"),
    zone2,
    zone3,
  };
}

/**
 * Official RTD profiles (and Fnq’s write-up of RTD 1500–2000) put a RoR step
 * right after drying/Maillard, then keep energy on through first crack so CO₂
 * leaves during the roast. Nano only has three slots, so after-crack negative
 * boost is skipped — that would hold gas in, which is the Rest idea.
 */
function suggestedRtdZones(
  firstCrackTime: number,
  totalTime: number,
  intent: RoastIntent,
  densityClass: DensityClass,
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  const fc = Math.max(90, firstCrackTime);
  const end = Math.max(fc + 20, totalTime);
  const moisture = intent.moisture;
  let dryScore = 0;
  if (moisture != null && moisture >= 12.5) dryScore += 3;
  else if (moisture != null && moisture >= 12) dryScore += 1.5;
  if (densityClass === "hard" && (intent.process === "natural" || intent.process === "anaerobic")) dryScore += 1;
  const zone1Dry =
    dryScore >= 2
      ? {
          ...zoneTemplate("drying", fc, end, clampBoost(2 + ((moisture ?? 11) - 11) * 0.5, 2, 4)),
          reason:
            moisture != null && moisture >= 12
              ? `Wet green (${moisture}%). RTD still dries first so the later CO₂ step has a stable front.`
              : "Dense natural/anaerobic lot. Extra RoR through the wet front before the RTD step.",
          reasonKey: moisture != null && moisture >= 12 ? "zoneWhy.rtdDryWet" : "zoneWhy.rtdDryDense",
          reasonVars: { m: moisture ?? 11 },
        }
      : null;

  const altNudge = intent.altitudeM >= 1800 || densityClass === "hard" ? 0.5 : 0;
  const mailBoost = clampBoost(2.5 + altNudge, 2, 4);
  const headroom = levelHeadroomC(dropTemp, fcTemp);
  const tightLevel = headroom != null && headroom < FC_BELOW_DROP_C + 1.5;
  const intoBoost = tightLevel ? 2 : clampBoost(3 + (densityClass === "hard" ? 0.5 : 0), 2, 4);
  const mailStart = zone1Dry ? Math.round(zone1Dry.endS) : 90;
  const mailEnd = Math.round(Math.max(mailStart + 24, Math.min(fc - 28, mailStart + 180)));
  const zoneMail: ZoneIntent = {
    enabled: true,
    startS: mailStart,
    endS: mailEnd,
    boost: mailBoost,
    kp: 1,
    kd: 1,
    role: "maillard",
    reason:
      "RTD RoR step after drying/Maillard (see KL RTD 1500–2000). Extra °C/min here moves CO₂ out so the cup is ready in 1–3 days, not 3–5.",
    reasonKey: "zoneWhy.rtdMail",
  };
  const intoStart = Math.round(Math.min(Math.max(mailEnd, fc - 32), fc - 8));
  const intoEnd = tightLevel ? fc : Math.round(Math.min(end, Math.max(intoStart + 16, fc + 12)));
  const zoneInto: ZoneIntent = {
    enabled: true,
    startS: intoStart,
    endS: Math.max(intoStart + 12, intoEnd),
    boost: intoBoost,
    kp: 1,
    kd: 1,
    role: "into-fc",
    reason: tightLevel
      ? "RTD through-crack energy, truncated at first crack so the roast-level drop still has a 4 °C band."
      : "RTD “T through crack”: keep energy on into first crack. Forces remaining CO₂ out and flattens the dip/flick. Rest profiles do this much less.",
    reasonKey: tightLevel ? "zoneWhy.rtdIntoTight" : "zoneWhy.rtdInto",
  };

  if (zone1Dry) return { zone1: zone1Dry, zone2: zoneMail, zone3: zoneInto };
  return { zone1: zoneMail, zone2: zoneInto, zone3: offZone("after-fc") };
}

export function resolveZones(
  intent: RoastIntent,
  firstCrackTime: number,
  totalTime: number,
  rorPoly: Point[] = [],
  densityClass: DensityClass = "medium",
  dropTemp?: number,
  fcTemp?: number,
): ZoneSet {
  if (intent.autoZones !== false) {
    return suggestedZones(firstCrackTime, totalTime, intent, rorPoly, densityClass, dropTemp, fcTemp);
  }
  return intent.zones ?? suggestedZones(firstCrackTime, totalTime, intent, rorPoly, densityClass, dropTemp, fcTemp);
}

export function zoneFields(zones: ZoneSet): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const id of ZONE_IDS) {
    const z = zones[id];
    const on = z.enabled && z.endS > z.startS;
    raw[`${id}_time_start`] = on ? z.startS.toFixed(1) : "0.0";
    raw[`${id}_time_end`] = on ? z.endS.toFixed(1) : "0.0";
    raw[`${id}_boost`] = on ? z.boost.toFixed(1) : "0.0";
    raw[`${id}_multiplier_Kp`] = (z.kp ?? 1).toFixed(1);
    raw[`${id}_multiplier_Kd`] = (z.kd ?? 1).toFixed(1);
  }
  return raw;
}

export function formatZoneSummary(
  z: ZoneIntent,
  roleLabel: (role: ZoneRole) => string = (r) => ZONE_ROLE_META[r].label,
  off = "off",
): string {
  if (!z.enabled || z.endS <= z.startS) return off;
  const sign = z.boost > 0 ? "+" : "";
  const role = z.role ? `${roleLabel(z.role)} · ` : "";
  return `${role}${formatClock(z.startS)}–${formatClock(z.endS)} · ${sign}${z.boost} °C/min`;
}
