import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BoostZones } from "../components/BoostZones";
import { Info } from "../../shared/components/Info";
import { WhyLink } from "../../shared/components/WhyLink";
import { InteractiveCurve } from "../components/InteractiveCurve";
import type { StageTile } from "../components/ChartStage";
import type { ModeSlots } from "./types";
import { MiniCurve } from "../components/MiniCurve";
import { Sheet } from "../../shared/components/Sheet";
import { ScrollFade } from "../../shared/components/ScrollFade";
import { AllRoasts, RoastLogBody, useNextLine } from "../components/RoastLog";
import { applyNextRoast, lotCount, lotRoasts, nextRoast } from "../lib/roastDial";
import { useMediaQuery } from "../../shared/hooks/useMediaQuery";
import type { RoastDevelopment, SavedProfile } from "../../shared/lib/storage";
import { roastSummary, shortOrigin } from "../lib/studioSummary";
import {
  Card,
  Field,
  Pill,
  Row,
  Segmented,
  Select,
  Toggle,
  Button,
} from "../../shared/components/ui";
import { Short } from "../../shared/components/Short";
import {
  formatClock,
  levelToTemp,
  sampleAtTime,
  timeAtValue,
} from "../lib/curve";
import {
  downloadText,
  generateProfile,
  inferFlavorsFromAdjustment,
  inferStyleFromCurve,
  densityFromVessel,
  formatZoneSummary,
  isAutoDensity,
  signed,
  YELLOW_TEMP,
  type RoastIntent,
  type ZoneRole,
} from "../lib/generate";
import { studioAttachment } from "../lib/ai/attachments";
import type { CoachAttachment } from "../../shared/lib/ai/chatStore";
import { activeZones, type Point } from "../../shared/lib/kpro";
import type { RoasterInfo } from "../../shared/lib/roasters";
import { useI18n } from "../../i18n/LocaleContext";
import {
  brewLabel,
  defText,
  densityLabel,
  flavorLabel,
  originLabel,
  processLabel,
  sizeLabel,
  styleLabel,
  varietyLabel,
} from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { smoothBehavior } from "../../shared/lib/motion";
import {
  BREWS,
  FLAVORS,
  ORIGINS,
  PROCESSES,
  STYLES,
  varietiesForSelect,
  flavorById,
  originById,
  recommendFlavor,
  varietyById,
  type FlavorId,
} from "../../shared/lib/knowledge";


type StudioTab = "parameters" | "flavor" | "zones" | "result" | "curve";
type SheetId = "coffee" | "target" | "flavor" | "zones" | "log" | "allRoasts" | "result";
type DensityEntry = "altitude" | "gl" | "vessel";

const VOLUME_KEY = "kaffe.densityVolumeMl";
const DEFAULT_VESSEL_ML = 90;

function densityEntry(intent: RoastIntent): DensityEntry {
  if (isAutoDensity(intent)) return "altitude";
  if (intent.densityVolumeMl != null) return "vessel";
  return "gl";
}

function readLastVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    const n = raw == null ? NaN : Number(raw);
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_VESSEL_ML;
  } catch {
    return DEFAULT_VESSEL_ML;
  }
}

function rememberVolume(ml: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(ml));
  } catch {
    /* quota / private mode */
  }
}

export function usePlanMode({
  intent,
  setIntent,
  library,
  lotId,
  onPatchProfile,
  onOpenLibrary,
  onSave,
  onBrew,
  onRoastNow,
  onAskCoach,
  roaster,
  roasterSelect,
  active,
  stageRef,
  ghost,
  pinMini,
}: {
  roaster: RoasterInfo;
  /** Roaster picker; the machine sets file formats today and, later, its own adjustments. */
  roasterSelect: ReactNode;
  /** True while the workspace shows the Plan stage (the pinned mini chart only shows then). */
  active: boolean;
  /** Library hover preview curve. */
  ghost?: Point[] | null;
  /** Keep the pinned mini chart showing (the Library sheet is open on a phone). */
  pinMini?: boolean;
  /** The workspace's chart stage element: the phone hero the mini chart watches and scrolls back to. */
  stageRef: RefObject<HTMLElement | null>;
  intent: RoastIntent;
  setIntent: (next: RoastIntent) => void;
  tab: StudioTab;
  setTab: (tab: StudioTab) => void;
  /** The saved roasts (the Roast log reads them) and the green lot being planned, when known. */
  library: readonly SavedProfile[];
  lotId?: string;
  /** Change a saved roast (its development verdict); the owner of the Library keeps the list in sync. */
  onPatchProfile: (id: string, partial: Partial<SavedProfile>) => void;
  onOpenLibrary: () => void;
  onSave: () => void;
  onBrew: () => void;
  onRoastNow: () => void;
  /** Open a new Coach chat with this design attached. */
  onAskCoach: (attachment: CoachAttachment) => void;
}): ModeSlots {
  const { t, locale } = useI18n();
  /** Saving again changes nothing on screen: the button says so for a moment. */
  const [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!savedFlash) return;
    const id = window.setTimeout(() => setSavedFlash(false), 1600);
    return () => window.clearTimeout(id);
  }, [savedFlash]);
  const zoneRole = (role: ZoneRole) => t(`boost.role.${role}` as MessageKey);
  const generated = useMemo(() => generateProfile(intent), [intent]);
  const origin = originById(intent.originId);
  const variety = varietyById(intent.varietyId);
  const preManual = useRef<{
    flavors: RoastIntent["flavors"];
    roastStyle: RoastIntent["roastStyle"];
  } | null>(null);
  const lg = useMediaQuery("(min-width: 1024px)");
  // lg+ and at least 720 px tall: the page fits the window and the long cards scroll inside themselves.
  const tall = useMediaQuery("(min-height: 720px)");
  const fit = lg && tall;
  const [sheet, setSheet] = useState<SheetId | null>(null);
  // The Roast log: the lot is its green lot, or its origin, variety and process.
  const lotIntent = useMemo(() => intent, [intent.originId, intent.varietyId, intent.process]); // eslint-disable-line react-hooks/exhaustive-deps
  const logRoasts = useMemo(() => lotRoasts(library, lotIntent, lotId), [library, lotIntent, lotId]);
  const logCount = useMemo(() => lotCount(library, lotIntent, lotId), [library, lotIntent, lotId]);
  const allRoasts = useMemo(() => (sheet === "allRoasts" || sheet === "log" ? lotRoasts(library, lotIntent, lotId, Infinity) : []), [sheet, library, lotIntent, lotId]);
  const nextLevel = useMemo(() => nextRoast(logRoasts), [logRoasts]);
  const nextLine = useNextLine();
  const [heroGone, setHeroGone] = useState(false);
  useEffect(() => {
    const el = stageRef.current;
    if (lg || !el || typeof IntersectionObserver === "undefined") {
      setHeroGone(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setHeroGone(!e.isIntersecting && e.boundingClientRect.top < 0), {
      rootMargin: "-100px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [lg]);

  function patch(partial: Partial<RoastIntent>) {
    const next: RoastIntent = { ...intent, ...partial };
    if (!("manualAnchors" in partial)) {
      next.manualAnchors = undefined;
      preManual.current = null;
    }
    setIntent(next);
  }

  function toggleFlavor(id: FlavorId) {
    const existing = intent.flavors.find((f) => f.id === id);
    if (existing) {
      const next = intent.flavors.filter((f) => f.id !== id);
      patch({
        flavors: next.length === 1 ? [{ ...next[0], weight: 1 }] : next,
      });
      return;
    }
    if (intent.flavors.length >= 2) {
      patch({
        flavors: [
          { ...intent.flavors[1], weight: 0.5 },
          { id, weight: 0.5 },
        ],
      });
      return;
    }
    if (intent.flavors.length === 1) {
      patch({
        flavors: [
          { ...intent.flavors[0], weight: 0.5 },
          { id, weight: 0.5 },
        ],
      });
      return;
    }
    patch({ flavors: [{ id, weight: 1 }] });
  }

  function setFlavorWeight(id: FlavorId, weight: number) {
    if (intent.flavors.length < 2) {
      patch({
        flavors: intent.flavors.map((x) =>
          x.id === id ? { ...x, weight } : x,
        ),
      });
      return;
    }
    const w = Math.max(0.05, Math.min(0.95, weight));
    patch({
      flavors: intent.flavors.map((x) =>
        x.id === id
          ? { ...x, weight: w }
          : { ...x, weight: Number((1 - w).toFixed(2)) },
      ),
    });
  }

  const beanNotes = (
    <>
      {(origin.notes || origin.cup) && (
        <p>
          <span className="text-label">
            {origin.cup
              ? `${defText(`originCup.${origin.id}` as MessageKey, t, origin.cup)}. `
              : ""}
          </span>
          {defText(
            `originNote.${origin.id}` as MessageKey,
            t,
            origin.notes,
          )}
        </p>
      )}
      {variety.notes && variety.id !== "unknown" && (
        <p>
          <span className="text-label">
            {varietyLabel(variety.id, t, variety.name)}
            {variety.cup
              ? ` · ${defText(`varietyCup.${variety.id}` as MessageKey, t, variety.cup)}. `
              : ". "}
          </span>
          {defText(
            `varietyNote.${variety.id}` as MessageKey,
            t,
            variety.notes,
          )}{" "}
          {t("studio.seedLine", {
            size: sizeLabel(variety.beanSize, t),
            density: densityLabel(variety.density, t),
          })}
        </p>
      )}
      {densityEntry(intent) === "altitude" ? (
        <p>
          <span className="text-label">
            {t("studio.densityAuto", {
              gl: generated.resolvedDensityGL,
              cls: densityLabel(generated.densityClass, t),
              m: intent.altitudeM,
            })}
          </span>
          {t("studio.densityAutoHelp")}
        </p>
      ) : densityEntry(intent) === "vessel" ? (
        <p>
          <span className="text-label">
            {t("studio.densityVesselLine", {
              gl: generated.resolvedDensityGL,
              cls: densityLabel(generated.densityClass, t),
              g: intent.densityMassG ?? "—",
              ml: intent.densityVolumeMl ?? "—",
            })}
          </span>
          {t("studio.densityVesselHelp")}
        </p>
      ) : (
        <p>
          <span className="text-label">
            {t("studio.densityManual", {
              gl: generated.resolvedDensityGL,
              cls: densityLabel(generated.densityClass, t),
            })}
          </span>
          {t("studio.densityManualHelp")}
        </p>
      )}
      {intent.moisture != null && (
        <p>
          <span className="text-label">
            {t("studio.moistureLine", { n: intent.moisture })}
          </span>
          {intent.moisture > 11
            ? t("studio.moistureWet")
            : intent.moisture < 11
              ? t("studio.moistureDry")
              : t("studio.moistureRef")}
        </p>
      )}
      {(intent.drinkPlan ?? "rest") === "rtd" ? (
        <p>
          <span className="text-label">{t("studio.rtdTitle")}</span>
          {t("studio.rtdHelp")}
        </p>
      ) : (
        <p>
          <span className="text-label">{t("studio.restTitle")}</span>
          {t("studio.restHelp")}
        </p>
      )}
    </>
  );

  const rowA = (lastA: boolean, compact = false) => ({
    origin: (
                <Row label={t("studio.origin")} dense={compact} inline={compact}>
                  <Select
                    value={intent.originId}
                    onChange={(id) => {
                      const o = originById(id);
                      patch({
                        originId: id,
                        process: o.typicalProcess,
                        altitudeM: o.typicalAltitude,
                        varietyId: o.suggestedVarietyId ?? "unknown",
                      });
                    }}
                  >
                    {ORIGINS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {originLabel(o.id, t, o.name)}
                      </option>
                    ))}
                  </Select>
                </Row>
    ),
    variety: (
                <Row label={t("studio.variety")} dense={compact} inline={compact}>
                  <Select
                    value={intent.varietyId || "unknown"}
                    onChange={(id) => patch({ varietyId: id })}
                  >
                    {varietiesForSelect(
                      (v) => varietyLabel(v.id, t, v.name),
                      locale,
                    ).map((v) => (
                      <option key={v.id} value={v.id}>
                        {varietyLabel(v.id, t, v.name)}
                      </option>
                    ))}
                  </Select>
                </Row>
    ),
    process: (
                <Row label={t("studio.process")} dense={compact} inline={compact}>
                  <Select
                    value={intent.process}
                    onChange={(v) =>
                      patch({ process: v as RoastIntent["process"] })
                    }
                  >
                    {PROCESSES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {processLabel(p.id, t)}
                      </option>
                    ))}
                  </Select>
                </Row>
    ),
    altitude: (
                <Row label={t("studio.altitude")} inline dense={compact}>
                  <input
                    type="number"
                    value={intent.altitudeM}
                    onChange={(e) =>
                      patch({ altitudeM: Number(e.target.value) })
                    }
                    className="w-24 bg-transparent text-right text-[15px] text-fg outline-none"
                  />
                </Row>
    ),
    density: (
                <Row label={t("studio.density")} dense={compact}>
                  <div className="flex w-full min-w-0 flex-col items-stretch gap-2 sm:items-end">
                    <Segmented
                      className="w-full sm:w-auto"
                      value={densityEntry(intent)}
                      options={[
                        ["altitude", t("studio.densityAlt")],
                        ["gl", t("studio.densityGLShort")],
                        ["vessel", t("studio.densityVessel")],
                      ] as const}
                      onChange={(id) => {
                            if (id === "altitude") {
                              patch({
                                autoDensity: true,
                                densityGL: undefined,
                                densityMassG: undefined,
                                densityVolumeMl: undefined,
                              });
                              return;
                            }
                            if (id === "gl") {
                              patch({
                                autoDensity: false,
                                densityGL: generated.resolvedDensityGL,
                                densityMassG: undefined,
                                densityVolumeMl: undefined,
                              });
                              return;
                            }
                            const volumeMl =
                              intent.densityVolumeMl ?? readLastVolume();
                            const massG =
                              intent.densityMassG ??
                              Math.round(
                                (generated.resolvedDensityGL * volumeMl) / 1000,
                              );
                            rememberVolume(volumeMl);
                            patch({
                              autoDensity: false,
                              densityVolumeMl: volumeMl,
                              densityMassG: massG,
                              densityGL:
                                densityFromVessel(massG, volumeMl) ??
                                generated.resolvedDensityGL,
                            });
                          }}
                    />
                    {densityEntry(intent) === "altitude" && (
                      <span className="text-[15px] text-fg">
                        {generated.resolvedDensityGL} g/L
                      </span>
                    )}
                    {densityEntry(intent) === "gl" && (
                      <input
                        type="number"
                        min={550}
                        max={820}
                        step={1}
                        value={intent.densityGL ?? generated.resolvedDensityGL}
                        onChange={(e) => {
                          if (e.target.value === "") {
                            patch({
                              autoDensity: true,
                              densityGL: undefined,
                              densityMassG: undefined,
                              densityVolumeMl: undefined,
                            });
                            return;
                          }
                          patch({
                            autoDensity: false,
                            densityGL: Number(e.target.value),
                            densityMassG: undefined,
                            densityVolumeMl: undefined,
                          });
                        }}
                        className="w-24 bg-transparent text-right text-[15px] text-fg outline-none"
                      />
                    )}
                    {densityEntry(intent) === "vessel" && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <label className="flex items-center gap-1">
                          <input
                            type="number"
                            min={20}
                            max={2000}
                            step={0.1}
                            value={intent.densityMassG ?? ""}
                            onChange={(e) => {
                              const densityMassG =
                                e.target.value === ""
                                  ? undefined
                                  : Number(e.target.value);
                              const volumeMl =
                                intent.densityVolumeMl ?? readLastVolume();
                              patch({
                                autoDensity: false,
                                densityMassG,
                                densityVolumeMl: volumeMl,
                                densityGL:
                                  densityFromVessel(densityMassG, volumeMl) ??
                                  intent.densityGL,
                              });
                            }}
                            className="w-16 bg-transparent text-right text-[15px] text-fg outline-none"
                          />
                          <span className="text-[12px] text-muted">
                            {t("studio.densityMassUnit")}
                          </span>
                        </label>
                        <span className="text-muted">/</span>
                        <label className="flex items-center gap-1">
                          <input
                            type="number"
                            min={50}
                            max={2000}
                            step={1}
                            value={intent.densityVolumeMl ?? ""}
                            onChange={(e) => {
                              const densityVolumeMl =
                                e.target.value === ""
                                  ? undefined
                                  : Number(e.target.value);
                              if (densityVolumeMl != null)
                                rememberVolume(densityVolumeMl);
                              patch({
                                autoDensity: false,
                                densityMassG: intent.densityMassG,
                                densityVolumeMl,
                                densityGL:
                                  densityFromVessel(
                                    intent.densityMassG,
                                    densityVolumeMl,
                                  ) ?? intent.densityGL,
                              });
                            }}
                            className="w-16 bg-transparent text-right text-[15px] text-fg outline-none"
                          />
                          <span className="text-[12px] text-muted">
                            {t("studio.densityVolUnit")}
                          </span>
                        </label>
                        <span className="text-[13px] text-muted">
                          = {generated.resolvedDensityGL} g/L
                        </span>
                      </div>
                    )}
                  </div>
                </Row>
    ),
    moisture: (
                <Row label={t("studio.moisture")} inline last={lastA} dense={compact}>
                  <input
                    type="number"
                    min={6}
                    max={16}
                    step={0.1}
                    placeholder={t("studio.moisturePh")}
                    value={intent.moisture ?? ""}
                    onChange={(e) =>
                      patch({
                        moisture:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      })
                    }
                    className="w-24 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
                  />
                </Row>
    ),
  });
  const rowsA = (lastA: boolean) => {
    const r = rowA(lastA);
    return (
      <>
        {r.origin}
        {r.variety}
        {r.process}
        {r.altitude}
        {r.density}
        {r.moisture}
      </>
    );
  };
  const rowsB = (
    <>
                <Row label={t("studio.brew")}>
                  <Select
                    value={intent.brew}
                    onChange={(v) => patch({ brew: v as RoastIntent["brew"] })}
                  >
                    {BREWS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {brewLabel(b.id, t)}
                      </option>
                    ))}
                  </Select>
                </Row>
                <Row label={t("studio.roastStyle")}>
                  <Select
                    value={intent.roastStyle}
                    onChange={(v) =>
                      patch({ roastStyle: v as RoastIntent["roastStyle"] })
                    }
                  >
                    {STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {styleLabel(s.id, t)}
                      </option>
                    ))}
                  </Select>
                </Row>
                <Row label={t("studio.cupTiming")} last>
                  <Segmented
                    className="w-full sm:w-auto"
                    value={intent.drinkPlan ?? "rest"}
                    options={[["rest", "Rest"], ["rtd", "RTD"]] as const}
                    onChange={(id) => patch({ drinkPlan: id })}
                  />
                </Row>
    </>
  );
  const fcInfoBody =
    intent.expectFc != null
      ? t("studio.expectFcSet", {
          fc: generated.firstCrackTemp.toFixed(1),
          level: Number(generated.profile.raw.recommended_level).toFixed(1),
          temp: (levelToTemp(generated.profile.roastLevels, Number(generated.profile.raw.recommended_level)) ?? 0).toFixed(1),
        })
      : t("studio.expectFcEmpty", { fc: generated.autoFirstCrackTemp.toFixed(1) });
  const levelSection = (
            <section>
              <div className="mb-2 flex items-center gap-1.5 px-1">
                <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("studio.roastLevel")}</h2>
                <Info title={t("studio.expectFc")}>{fcInfoBody}</Info>
              </div>
              <Card>
                <Row label={t("studio.autoLevel")} inline>
                  <Toggle
                    on={intent.autoLevel}
                    onChange={(on) => patch({ autoLevel: on })}
                  />
                </Row>
                <Row label={t("studio.expectFc")} last inline>
                  <input
                    type="number"
                    min={185}
                    max={222}
                    step={0.1}
                    placeholder={`${generated.autoFirstCrackTemp.toFixed(1)} auto`}
                    value={intent.expectFc ?? ""}
                    onChange={(e) =>
                      patch({
                        expectFc:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      })
                    }
                    className="w-24 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
                  />
                </Row>
              </Card>
              {!intent.autoLevel && (
                <Card className="mt-2 px-4 py-3">
                  <div className="mb-2 flex justify-between text-[13px] text-label">
                    <span>{t("studio.level")}</span>
                    <span className="text-fg">
                      {intent.level.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.1}
                    value={intent.level}
                    onChange={(e) => patch({ level: Number(e.target.value) })}
                    className="w-full"
                  />
                </Card>
              )}
            </section>
  );
  const boostZones = (
            <BoostZones
              intent={intent}
              generated={generated}
              onChange={(partial) => setIntent({ ...intent, ...partial })}
            />
  );
  const flavorSection = (
          <div className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between px-1">
                <h2 className="text-[17px] font-semibold">
                  {t("studio.flavorGoal")}
                </h2>
                <span className="rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted">
                  {intent.flavors.length}/2
                </span>
              </div>
              <div className="mb-3 flex justify-end px-1">
                <Info title={t("studio.flavorGoal")}>{t("studio.flavorHelp")}</Info>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FLAVORS.map((f) => {
                  const rec = recommendFlavor(
                    f.id,
                    intent.process,
                    intent.roastStyle,
                    origin,
                    variety,
                    generated.densityClass,
                  );
                  const idx = intent.flavors.findIndex((x) => x.id === f.id);
                  const selected = idx >= 0;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleFlavor(f.id)}
                      className={`relative rounded-2xl bg-card p-3 text-left ${
                        selected ? "ring-2 ring-accent" : ""
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent text-[11px] font-bold">
                          {idx + 1}
                        </span>
                      )}
                      <div className="text-xl">{f.icon}</div>
                      <div className="mt-1 text-[13px] font-semibold">
                        {flavorLabel(f.id, t)}
                      </div>
                      <Pill
                        tone={
                          rec === "recommended"
                            ? "green"
                            : rec === "avoid"
                              ? "orange"
                              : "muted"
                        }
                      >
                        {rec === "recommended"
                          ? t("common.recommended")
                          : rec === "avoid"
                            ? t("common.notRecommended")
                            : t("common.neutral")}
                      </Pill>
                    </button>
                  );
                })}
              </div>
            </div>

            {intent.flavors.map((pick) => {
              const f = flavorById(pick.id);
              const rec = recommendFlavor(
                f.id,
                intent.process,
                intent.roastStyle,
                origin,
                variety,
                generated.densityClass,
              );
              const suggestedLevel = STYLES.find(
                (s) => s.id === f.suggestedStyle,
              )?.level;
              return (
                <Card key={f.id} className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <div className="text-[16px] font-semibold">
                        {flavorLabel(f.id, t)}
                      </div>
                      <Pill
                        tone={
                          rec === "recommended"
                            ? "green"
                            : rec === "avoid"
                              ? "orange"
                              : "muted"
                        }
                      >
                        {rec === "recommended"
                          ? t("common.recommended")
                          : rec === "avoid"
                            ? t("common.notRecommended")
                            : t("common.neutral")}
                      </Pill>
                    </div>
                    <button
                      type="button"
                      className="text-muted"
                      onClick={() => toggleFlavor(f.id)}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="mb-1 flex justify-between text-[13px] text-label">
                    <span>{t("studio.flavorAdj")}</span>
                    <span className="text-fg">
                      {Math.round(pick.weight * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={pick.weight}
                    onChange={(e) =>
                      setFlavorWeight(pick.id, Number(e.target.value))
                    }
                    className="mb-4 w-full"
                  />
                  <details open className="text-[13px]">
                    <summary className="cursor-pointer font-semibold text-accent-ink">
                      {t("studio.roastStrategy")}
                    </summary>
                    <div className="mt-3 space-y-3 text-label">
                      <p>
                        {t("studio.suggestedLevel")}{" "}
                        <span className="text-green">
                          {styleLabel(f.suggestedStyle, t)}
                          {suggestedLevel != null
                            ? ` L${suggestedLevel.toFixed(1)}`
                            : ""}{" "}
                          {f.suggestedStyle === intent.roastStyle
                            ? t("studio.alreadyCurrent")
                            : ""}
                        </span>
                      </p>
                      <ul className="list-disc space-y-1 pl-4">
                        {t(`flavorStrat.${f.id}` as MessageKey)
                          .split(" · ")
                          .map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                      </ul>
                      <p>
                        <span className="text-fg">
                          {t("studio.whyPrefix")}
                        </span>
                        {t(`flavorWhy.${f.id}` as MessageKey)}
                      </p>
                      <p>
                        {t("studio.expected", {
                          expected: t(`flavorExp.${f.id}` as MessageKey),
                          tradeoffs: t(`flavorTrade.${f.id}` as MessageKey),
                        })}
                      </p>
                      <p className="text-orange">
                        {t(`flavorWarn.${f.id}` as MessageKey)}
                      </p>
                    </div>
                  </details>
                </Card>
              );
            })}
          </div>
  );
  const roasterCard = (
            <Card className="md:hidden">
              <Row label={t("roaster.label")} last inline>
                {roasterSelect}
              </Row>
            </Card>
  );
  const chartCard = (
        <div className={lg ? "min-h-0 flex-1" : undefined}>
          <Card className={lg ? "flex h-full flex-col p-3" : "p-4"}>
            <div className={lg ? "hidden" : "mb-2 flex items-center justify-between"}>
              <h2 className="text-[15px] font-semibold">
                {t("studio.curvePreview")}
              </h2>
              <span className="hidden text-[12px] text-muted sm:inline">
                {t("studio.curveHint")}
              </span>
            </div>
            {generated.roastPoly.length < 2 && <p className="mb-2 text-[13px] text-muted">{t("plan.noCurve")}</p>}
            <InteractiveCurve
              fill={lg}
              ghost={ghost}
              poly={generated.roastPoly}
              anchors={generated.profile.roast.anchors}
              ror={generated.rorPoly}
              fan={generated.fanPoly}
              yellowTime={
                timeAtValue(generated.roastPoly, YELLOW_TEMP) ?? undefined
              }
              fcTime={generated.firstCrackTime}
              endTime={generated.totalTime}
              zones={activeZones(generated.profile.raw)}
              canReset={generated.manual}
              onReset={() => {
                const snap = preManual.current;
                preManual.current = null;
                setIntent({
                  ...intent,
                  manualAnchors: undefined,
                  flavors: snap?.flavors ?? intent.flavors,
                  roastStyle: snap?.roastStyle ?? intent.roastStyle,
                });
              }}
              onAnchorsChange={(anchors) => {
                if (!intent.manualAnchors) {
                  preManual.current = {
                    flavors: intent.flavors,
                    roastStyle: intent.roastStyle,
                  };
                }
                const next: RoastIntent = { ...intent, manualAnchors: anchors };
                const preview = generateProfile(next);
                next.flavors = inferFlavorsFromAdjustment(
                  preview.breakdown.flavor,
                );
                const dropTemp =
                  sampleAtTime(preview.roastPoly, preview.totalTime) ??
                  anchors[anchors.length - 1]?.v ??
                  212;
                // The drop the style itself produced (medium/dark may raise it, KAF-17) is not a style
                // change: only re-infer when the user moved the drop away from it.
                const auto = generateProfile({
                  ...intent,
                  manualAnchors: undefined,
                });
                const autoDrop =
                  sampleAtTime(auto.roastPoly, auto.totalTime) ?? dropTemp;
                if (Math.abs(dropTemp - autoDrop) >= 0.6)
                  next.roastStyle = inferStyleFromCurve(
                    preview.dtr,
                    dropTemp,
                    preview.devTime,
                  );
                setIntent(next);
              }}
            />
            {generated.manual && (
              <div className="mt-2 text-[12px] text-accent-ink">
                <Short text={t("studio.curveManual")} title={t("studio.curvePreview")} max={90} />
              </div>
            )}
          </Card>
        </div>

  );
  const resultCard = (
        <Card>
          <div className="flex items-center justify-between gap-3 px-4 pt-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted">
              {t("studio.result")}
            </h2>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                {t("studio.doseHeuristic")}
                <Info title={t("studio.dose")}>{t("studio.doseHint")}</Info>
              </span>
              <WhyLink
                target={{ topic: "roast", section: "development" }}
                className="text-[13px]"
              />
            </span>
          </div>
          <div className="grid grid-cols-2 sm:block">
            <Field
              className="col-span-2"
              label={t("studio.cupTiming")}
              value={
                (intent.drinkPlan ?? "rest") === "rtd"
                  ? t("studio.cupRtd")
                  : t("studio.cupRest")
              }
            />
            <Field
              className="col-span-2"
              label={t("studio.curveName")}
              value={generated.curveName}
            />
            <Field
              className="col-span-2"
              label={t("studio.onNano")}
              value={generated.profile.name}
            />
            <Field
              label={t("studio.drop")}
              value={`L${Number(generated.profile.raw.recommended_level).toFixed(1)} · ${(levelToTemp(generated.profile.roastLevels, Number(generated.profile.raw.recommended_level)) ?? 0).toFixed(1)} °C`}
            />
            <Field
              label={t("studio.colourChange")}
              value={`${YELLOW_TEMP.toFixed(1)} °C · ${formatClock(timeAtValue(generated.roastPoly, YELLOW_TEMP) ?? generated.dryTime)}`}
            />
            <Field
              label={t("studio.fcTemp")}
              value={`${generated.firstCrackTemp.toFixed(1)} °C${intent.expectFc != null ? t("studio.fcSet") : ""}`}
            />
            <Field
              label={t("studio.fcTime")}
              value={formatClock(generated.firstCrackTime)}
            />
            <Field
              label={t("studio.totalTime")}
              value={formatClock(generated.totalTime)}
            />
            <Field
              label={t("studio.pace")}
              value={
                generated.family === "nordic"
                  ? t("pace.nordic")
                  : generated.family === "slow"
                    ? t("pace.slow")
                    : t("pace.classic")
              }
            />
            <Field
              label={t("studio.dtr")}
              value={`${(generated.dtr * 100).toFixed(1)}%`}
            />
            <Field
              label={t("studio.dose")}
              title={t("studio.doseHint")}
              value={t("studio.doseValue", {
                ratio: generated.doseRatio.toLocaleString(
                  locale === "es" ? "es" : "en",
                  { minimumFractionDigits: 1, maximumFractionDigits: 1 },
                ),
              })}
            />
            {!generated.doseCapMet && (
              <div className="col-span-2 px-4 pb-1 text-[12px] leading-snug text-amber-300">
                <Short
                  text={generated.doseHeavyGoal ? t("studio.doseWarnHeavy") : t("studio.doseWarn")}
                  title={t("studio.dose")}
                  max={90}
                />
              </div>
            )}
            {generated.devShortened && (
              <div className="col-span-2 px-4 pb-1 text-[12px] leading-snug text-amber-300">
                <Short text={t("studio.devShortened")} title={t("studio.development")} max={90} />
              </div>
            )}
            <Field
              label={t("studio.dehydration")}
              value={`${formatClock(generated.dryTime)} · ${generated.drySlope.toFixed(1)} °C/min`}
            />
            <Field
              label={t("studio.maillard")}
              value={`${formatClock(generated.mailTime)} · ${generated.mailSlope.toFixed(1)} °C/min`}
            />
            <Field
              label={t("studio.development")}
              value={`${formatClock(generated.devTime)} · ${generated.devSlope.toFixed(1)} °C/min`}
            />
            <Field
              className="col-span-2"
              label={t("studio.fan")}
              value={`${Math.round(sampleAtTime(generated.fanPoly, 40) ?? 0).toLocaleString()} → ${Math.round(sampleAtTime(generated.fanPoly, generated.totalTime) ?? 0).toLocaleString()} RPM`}
            />
            <Field
              label={t("studio.preheat")}
              value={`${generated.preheatPower} W`}
            />
            <Field
              label={t("studio.density")}
              value={`${generated.resolvedDensityGL} g/L · ${densityLabel(generated.densityClass, t)}`}
            />
            <Field
              className="col-span-2"
              label={t("studio.zone1")}
              value={formatZoneSummary(
                generated.zones.zone1,
                zoneRole,
                t("common.off"),
              )}
            />
            <Field
              className="col-span-2"
              label={t("studio.zone2")}
              value={formatZoneSummary(
                generated.zones.zone2,
                zoneRole,
                t("common.off"),
              )}
            />
            <Field
              className="col-span-2"
              label={t("studio.zone3")}
              value={formatZoneSummary(
                generated.zones.zone3,
                zoneRole,
                t("common.off"),
              )}
            />
          </div>
        </Card>

  );
  const breakdownCard = (
        <Card className="p-4">
          <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-muted">
            {t("studio.breakdown")}
          </h2>
          {(() => {
            const cards = (
              [
                [t("studio.bdOrigin"), generated.breakdown.origin],
                [
                  t("studio.bdVariety", {
                    name: varietyLabel(variety.id, t, variety.name),
                  }),
                  generated.breakdown.variety,
                ],
                [
                  intent.moisture != null
                    ? t("studio.bdMoistureSet", { n: intent.moisture })
                    : t("studio.bdMoistureOff"),
                  generated.breakdown.moisture,
                ],
                [
                  t("studio.bdDensity", {
                    gl: generated.resolvedDensityGL,
                    cls: densityLabel(generated.densityClass, t),
                  }),
                  generated.breakdown.density,
                ],
                [
                  t("studio.bdFlavor", {
                    names:
                      intent.flavors
                        .map((f) => flavorLabel(f.id, t))
                        .join(" + ") || t("studio.bdFlavorNone"),
                  }),
                  generated.breakdown.flavor,
                ],
                [t("studio.bdTotal"), generated.breakdown.total],
              ] as const
            )
              .map(([title, adj]) => {
                const lines = [
                  adj.fcTemp !== 0 &&
                    Number(adj.fcTemp.toFixed(1)) !== 0 &&
                    t("studio.bdFc", { v: signed(adj.fcTemp, "°C", 1) }),
                  Math.round(adj.preheatW) !== 0 &&
                    t("studio.bdPreheat", { v: signed(adj.preheatW, "W") }),
                  Math.round(adj.dryingS) !== 0 &&
                    t("studio.bdDrying", { v: signed(adj.dryingS, "s") }),
                  Math.round(adj.midS) !== 0 &&
                    t("studio.bdMid", { v: signed(adj.midS, "s") }),
                  Math.round(adj.developmentS) !== 0 &&
                    t("studio.bdDev", { v: signed(adj.developmentS, "s") }),
                  Math.round(adj.fanRpm) !== 0 &&
                    t("studio.bdFan", { v: signed(adj.fanRpm, " RPM") }),
                ].filter((l): l is string => !!l);
                return { title, lines };
              })
              .filter((c) => c.lines.length > 0);
            if (cards.length === 0)
              return (
                <p className="text-[13px] text-muted">{t("studio.bdNone")}</p>
              );
            return (
              <div className="grid gap-3 text-[12px] sm:grid-cols-2 lg:grid-cols-1">
                {cards.map(({ title, lines }) => (
                  <div key={title} className="rounded-xl bg-card2 p-3">
                    <div className="mb-2 font-semibold text-fg">{title}</div>
                    <div className="space-y-1 text-label">
                      {lines.map((l) => (
                        <div key={l}>{l}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </Card>

  );
  /** Desk (lg+): the actions sit in the Result card, two to a row; phones and tablets keep the full-width stack. */
  const actionsRow = (size: "sm" | "md", wrap: string, desk = false) => (
    <div
      className={`grid grid-cols-2 gap-2 ${desk ? "" : "sm:flex sm:flex-wrap sm:[&>button]:whitespace-nowrap"} ${wrap}`}
      data-testid="plan-actions"
    >
      <Button
        size={size}
        onClick={() => {
          onSave();
          setSavedFlash(true);
        }}
        className={desk ? "col-span-2" : "col-span-2 sm:col-span-1"}
        aria-live="polite"
      >
        {savedFlash ? `${t("studio.savedLibrary")} ✓` : t("studio.saveLibrary")}
      </Button>
      <Button size={size} variant="secondary" onClick={() => downloadText(generated.profile.fileName, generated.kproText)}>
        {t("studio.downloadFile", { ext: roaster.profileExt })}
      </Button>
      <Button size={size} variant="secondary" onClick={onBrew}>
        {t("studio.brewThis")}
      </Button>
      {/* The banner (desk) and the bottom bar (phones) carry "Roast this now". */}
      <Button
        size={size}
        variant="secondary"
        onClick={() => onAskCoach(studioAttachment(intent, t("coach.label.studio", { name: generated.curveName })))}
        title={size === "sm" ? t("coach.askStudio") : undefined}
        className={desk ? "col-span-2" : ""}
      >
        {size === "sm" ? t("coach.askShort") : t("coach.askStudio")}
      </Button>
    </div>
  );
  const enabledZones = (["zone1", "zone2", "zone3"] as const).filter((z) => generated.zones[z]?.enabled).length;
  const zonesText =
    enabledZones === 0 ? t("studio.zonesNone") : enabledZones === 1 ? t("studio.zonesOne") : t("studio.zonesMany", { n: enabledZones });
  const level = Number(generated.profile.raw.recommended_level);
  const dropC = levelToTemp(generated.profile.roastLevels, level) ?? 0;
  const dtrText = `${(generated.dtr * 100).toFixed(1)}%`;
  const timing = (intent.drinkPlan ?? "rest") === "rtd" ? "RTD" : "Rest";
  const originName = originLabel(origin.id, t, origin.name);
  const lotTitle = [shortOrigin(originName), variety.id === "unknown" ? "" : varietyLabel(variety.id, t, variety.name)].filter(Boolean).join(" ");
  const fanText = t("plan.fanLine", {
    a: Math.round(sampleAtTime(generated.fanPoly, 40) ?? 0).toLocaleString(),
    b: Math.round(sampleAtTime(generated.fanPoly, generated.totalTime) ?? 0).toLocaleString(),
  });
  const useNext = () => {
    if (!nextLevel) return;
    const next = applyNextRoast(intent, nextLevel);
    patch({ autoLevel: next.autoLevel, level: next.level });
  };
  const judge = (id: string, development: RoastDevelopment | undefined) => onPatchProfile(id, { development });
  const logInfo = (
    <Info title={t("rlog.title")}>
      <p>{t("rlog.info")}</p>
    </Info>
  );

  // Sheets: the desk cards open them for the long parts, the phone tiles open one each.
  const closeSheet = () => setSheet(null);
  const sheetShell = (id: string, title: string, body: ReactNode, extra?: ReactNode) => (
    <Sheet onClose={closeSheet} labelledBy={id} className="max-h-[88vh] max-w-md bg-card">
      {(close) => (
        <>
          <div data-sheet-drag className="flex items-center gap-1.5 px-5 pt-3 pb-2">
            <h3 id={id} className="text-[18px] font-semibold text-fg">
              {title}
            </h3>
            {extra}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{body}</div>
          <div className="px-5 pt-2 pb-4">
            <Button className="w-full" onClick={close}>
              {t("coffees.done")}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
  const sheets = (
    <>
      {sheet === "coffee" &&
        sheetShell(
          "plan-coffee-title",
          t("green.title"),
          <Card>{rowsA(true)}</Card>,
          <Info title={t("studio.beanInfo")}>
            <div className="space-y-2 text-[12px] leading-relaxed">{beanNotes}</div>
          </Info>,
        )}
      {sheet === "target" &&
        sheetShell(
          "plan-target-title",
          t("plan.target"),
          <div className="space-y-4">
            {roasterCard}
            <Card>{rowsB}</Card>
            {levelSection}
          </div>,
        )}
      {sheet === "flavor" && sheetShell("plan-flavor-title", t("studio.flavor"), flavorSection)}
      {sheet === "zones" && sheetShell("plan-zones-title", t("boost.title"), boostZones)}
      {sheet === "log" &&
        sheetShell(
          "plan-log-title",
          t("rlog.title"),
          <div className="space-y-3 px-2">
            <RoastLogBody roasts={logRoasts} count={logCount} next={nextLevel} onUse={useNext} />
            {allRoasts.length > 0 && <AllRoasts roasts={allRoasts} onJudge={judge} />}
          </div>,
          logInfo,
        )}
      {sheet === "allRoasts" && sheetShell("plan-roasts-title", t("rlog.sheetTitle", { n: logCount }), <AllRoasts roasts={allRoasts} onJudge={judge} />, logInfo)}
      {sheet === "result" &&
        sheetShell(
          "plan-result-title",
          t("studio.result"),
          <div className="space-y-4">
            {resultCard}
            {breakdownCard}
          </div>,
        )}
    </>
  );

  const slots = {
    tiles: [
      [t("studio.totalTime"), formatClock(generated.totalTime)],
      [t("studio.fcTime"), formatClock(generated.firstCrackTime)],
      [t("studio.dtr"), dtrText],
    ] as StageTile[],
    note: `${t("studio.drop")} ${dropC.toFixed(1)} °C · L${level.toFixed(1)}`,
    summary: [
      formatClock(generated.totalTime),
      t("plan.sumFc", { t: formatClock(generated.firstCrackTime) }),
      t("plan.sumDtr", { p: dtrText }),
      t("plan.sumDrop", { c: Math.round(dropC) }),
      `L${level.toFixed(1)}`,
    ].join(" · "),
    chart: chartCard,
  };

  if (lg) {
    const card = `flex min-w-0 flex-col p-4 ${fit ? "min-h-0" : ""}`;
    const cardHead = "text-[17px] font-semibold text-fg";
    const link = "min-h-6 shrink-0 text-[12px] font-semibold text-accent-ink";
    const body = (children: ReactNode) => (
      <ScrollFade inner={fit} className="-mx-4 px-4">
        {children}
      </ScrollFade>
    );
    const rows = rowA(true, true);
    const chip = "min-h-7 rounded-full px-2.5 py-1 text-[12px] font-medium";
    return {
      ...slots,
      tiles: [] as StageTile[],
      panel: (
        <>
          <div
            data-testid="plan-cards"
            className={`grid min-w-0 grid-cols-3 gap-3.5 ${fit ? "h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}
          >
            <Card className={card}>
              <div data-tone="orange" className="flex min-w-0 items-center gap-x-1.5">
                <h3 className={`${cardHead} min-w-0 truncate text-orange`}>{t("green.title")}</h3>
                <Info title={t("studio.beanInfo")}>
                  <div className="space-y-2 text-[12px] leading-relaxed">{beanNotes}</div>
                </Info>
              </div>
              <div className="mt-1 mb-2 truncate text-[18px] font-bold">{lotTitle}</div>
              {body(
                <div className="-mx-4">
                  {/* A native select cannot ellipsize a long origin: the card shows it as text, the sheet edits it. */}
                  <Row dense inline label={t("studio.origin")}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setSheet("coffee")}
                      className="block min-h-6 max-w-full truncate text-right text-[15px] font-medium text-accent-ink"
                    >
                      {originLabel(origin.id, t, origin.name)}
                    </button>
                  </Row>
                  {rows.variety}
                  {rows.process}
                  {rows.altitude}
                  <Row dense inline label={t("studio.density")} last>
                    <span className="text-[15px] text-fg tabular-nums">{generated.resolvedDensityGL} g/L</span>
                  </Row>
                </div>,
              )}
              {/* The lots link sits by All details: in the header it squeezed the card's title. */}
              <div className="mt-1 flex min-w-0 flex-wrap items-center justify-between gap-x-2">
                <button type="button" aria-haspopup="dialog" onClick={() => setSheet("coffee")} className={`${link} text-[13px]`}>
                  {t("plan.allDetails")} <span aria-hidden="true">›</span>
                </button>
                <button type="button" onClick={onOpenLibrary} className={`${link} text-[13px]`}>
                  {t("plan.greenLots")} <span aria-hidden="true">›</span>
                </button>
              </div>
            </Card>

            <Card className={card}>
              <div className="flex items-center gap-1.5">
                <h3 className={cardHead}>{t("plan.target")}</h3>
                <Info title={t("studio.expectFc")}>{fcInfoBody}</Info>
                <span className="ml-auto min-w-0 truncate text-[12px] text-muted">{styleLabel(intent.roastStyle, t)}</span>
              </div>
              <div className="mt-1 text-[34px] leading-none font-bold tracking-tight tabular-nums" data-testid="plan-level">
                L{level.toFixed(1)}
              </div>
              <Segmented
                className="@container mt-2 w-full shrink-0 [&>button]:flex-1! [&>button]:px-1!"
                value={intent.roastStyle}
                options={STYLES.map((x) => [x.id, styleLabel(x.id, t)] as const)}
                onChange={(id) => patch({ roastStyle: id })}
              />
              {body(
                <div className="-mx-4 mt-1">
                  <Row dense inline label={t("studio.brew")}>
                    <Select value={intent.brew} onChange={(v) => patch({ brew: v as RoastIntent["brew"] })}>
                      {BREWS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {brewLabel(b.id, t)}
                        </option>
                      ))}
                    </Select>
                  </Row>
                  <Row dense inline label={t("studio.cupTiming")}>
                    <Segmented
                      value={intent.drinkPlan ?? "rest"}
                      options={[["rest", "Rest"], ["rtd", "RTD"]] as const}
                      onChange={(id) => patch({ drinkPlan: id })}
                    />
                  </Row>
                  <Row dense inline label={t("studio.autoLevel")}>
                    <Toggle on={intent.autoLevel} onChange={(on) => patch({ autoLevel: on })} />
                  </Row>
                  {!intent.autoLevel && (
                    <div className="px-4 py-2">
                      <input
                        type="range"
                        min={0}
                        max={6}
                        step={0.1}
                        value={intent.level}
                        aria-label={t("studio.level")}
                        onChange={(e) => patch({ level: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  )}
                  <Row dense inline last label={t("studio.expectFc")}>
                    <input
                      type="number"
                      min={185}
                      max={222}
                      step={0.1}
                      placeholder={`${generated.autoFirstCrackTemp.toFixed(1)} auto`}
                      value={intent.expectFc ?? ""}
                      onChange={(e) => patch({ expectFc: e.target.value === "" ? undefined : Number(e.target.value) })}
                      className="w-24 bg-transparent text-right text-[15px] text-fg outline-none placeholder:text-muted"
                    />
                  </Row>
                </div>,
              )}
            </Card>

            <Card className={card}>
              <div className="flex items-center gap-1.5">
                <h3 className={cardHead}>{t("studio.flavor")}</h3>
                <Info title={t("studio.flavorGoal")}>{t("studio.flavorHelp")}</Info>
                <span className="ml-auto rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted tabular-nums">{intent.flavors.length}/2</span>
              </div>
              <div className="mt-1 mb-2 truncate text-[18px] font-bold">
                {intent.flavors.map((f) => flavorLabel(f.id, t)).join(" + ") || t("plan.noFlavor")}
              </div>
              {body(
                <div className="flex flex-wrap gap-1.5">
                  {FLAVORS.map((f) => {
                    const on = intent.flavors.some((x) => x.id === f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleFlavor(f.id)}
                        className={`${chip} ${on ? "bg-accent text-on-accent" : "bg-card2 text-label"}`}
                      >
                        {f.icon} {flavorLabel(f.id, t)}
                      </button>
                    );
                  })}
                </div>,
              )}
              <button type="button" aria-haspopup="dialog" onClick={() => setSheet("flavor")} className={`${link} mt-1 self-start text-[13px]`}>
                {t("plan.flavorEdit")} <span aria-hidden="true">›</span>
              </button>
            </Card>

            <Card className={card}>
              <div className="flex items-center gap-1.5">
                <h3 className={cardHead}>{t("boost.title")}</h3>
              </div>
              <div className="mt-1 text-[24px] leading-tight font-bold tracking-tight">{zonesText}</div>
              <div className="mt-0.5 text-[12px] text-muted tabular-nums">{fanText}</div>
              {body(
                <div className="mt-2 space-y-1 text-[12px] text-label">
                  {(["zone1", "zone2", "zone3"] as const)
                    .filter((z) => generated.zones[z]?.enabled)
                    .map((z) => (
                      <div key={z}>
                        <span className="text-muted">{t(`studio.${z}` as MessageKey)} </span>
                        {formatZoneSummary(generated.zones[z], zoneRole, t("common.off"))}
                      </div>
                    ))}
                </div>,
              )}
              <button type="button" aria-haspopup="dialog" onClick={() => setSheet("zones")} className={`${link} mt-1 self-start text-[13px]`}>
                {t("plan.editZones")} <span aria-hidden="true">›</span>
              </button>
            </Card>

            <Card className={card}>
              <div className="flex items-center gap-1.5">
                <h3 className={`${cardHead} min-w-0 truncate`}>{t("rlog.title")}</h3>
                {logInfo}
                <span className="ml-auto hidden shrink-0 text-[12px] whitespace-nowrap text-muted xl:inline">{t("rlog.thisLot")}</span>
              </div>
              {body(
                <div className="mt-1 flex h-full flex-col">
                  <RoastLogBody roasts={logRoasts} count={logCount} next={nextLevel} onUse={useNext} onAll={() => setSheet("allRoasts")} />
                </div>,
              )}
            </Card>

            <Card className={card}>
              <div className="flex flex-wrap items-center gap-x-1.5">
                <h3 className={cardHead}>{t("studio.result")}</h3>
                <button type="button" aria-haspopup="dialog" onClick={() => setSheet("result")} className={`${link} ml-auto`}>
                  {t("plan.fullResult")} <span aria-hidden="true">›</span>
                </button>
              </div>
              <div className="mt-1 truncate text-[18px] font-bold" title={generated.curveName}>
                {generated.curveName}
              </div>
              <div className="mb-2 truncate text-[12px] text-muted tabular-nums" data-testid="plan-file">
                {generated.profile.fileName}
              </div>
              {body(actionsRow("sm", "", true))}
            </Card>
          </div>
          {sheets}
        </>
      ),
    };
  }

  const tile = "obsidian min-w-0 rounded-3xl p-3.5 text-left";
  const statLabel = "text-[12px] font-semibold text-muted";
  const statValue = "truncate text-[24px] leading-tight font-bold tracking-tight tabular-nums";
  const sub = "truncate text-[12px] text-muted";
  const tileHead = (label: string, cls = "") => (
    <div className={`${statLabel} ${cls}`}>
      {label} <span aria-hidden="true">›</span>
    </div>
  );
  const openTile = (id: SheetId) => ({ type: "button" as const, "aria-haspopup": "dialog" as const, onClick: () => setSheet(id) });

  return {
    ...slots,
    panel: (
      <div className="space-y-3">
        <div data-testid="plan-tiles" className="grid grid-cols-2 gap-2.5">
          <button {...openTile("coffee")} data-testid="roast-tile-coffee" className={`${tile} ring-2 ring-orange ring-inset`}>
            {tileHead(t("green.title"), "text-orange")}
            <div className="truncate text-[18px] leading-tight font-bold">{lotTitle}</div>
            <div className={sub}>{[processLabel(intent.process, t).toLowerCase(), intent.altitudeM > 0 ? `${Math.round(intent.altitudeM)} m` : ""].filter(Boolean).join(" · ")}</div>
          </button>
          <button {...openTile("target")} data-testid="roast-tile-target" className={tile}>
            {tileHead(t("plan.target"))}
            <div className={statValue}>L{level.toFixed(1)}</div>
            <div className={sub}>{t("plan.tileLevel", { style: styleLabel(intent.roastStyle, t), timing })}</div>
          </button>
          <button {...openTile("flavor")} data-testid="roast-tile-flavor" className={tile}>
            {tileHead(t("studio.flavor"))}
            <div className="truncate text-[18px] leading-tight font-bold">{intent.flavors.map((f) => flavorLabel(f.id, t)).join(" + ") || t("plan.noFlavor")}</div>
            <div className={`${sub} tabular-nums`}>{intent.flavors.length}/2</div>
          </button>
          <button {...openTile("zones")} data-testid="roast-tile-zones" className={tile}>
            {tileHead(t("boost.title"))}
            <div className="truncate text-[18px] leading-tight font-bold">{zonesText}</div>
            <div className={`${sub} tabular-nums`}>{fanText}</div>
          </button>
          <button {...openTile("log")} data-testid="roast-tile-log" className={tile}>
            {tileHead(t("rlog.title"))}
            <div className={statValue}>{logCount === 1 ? t("rlog.countOne") : t("rlog.count", { n: logCount })}</div>
            <div className={`${nextLevel ? "font-semibold text-accent-ink" : ""} ${sub}`}>{nextLevel ? nextLine(nextLevel) : t("rlog.thisLot")}</div>
          </button>
          <button {...openTile("result")} data-testid="roast-tile-result" className={tile}>
            {tileHead(t("studio.result"))}
            <div className="truncate text-[18px] leading-tight font-bold">{generated.curveName}</div>
            <div className={`${sub} tabular-nums`}>
              {roastSummary({ style: styleLabel(intent.roastStyle, t), level, fcTemp: generated.firstCrackTemp, plan: timing })}
            </div>
          </button>
        </div>
        {actionsRow("md", "")}
        {sheets}
      </div>
    ),
    extras: (
      <>
      {active && (
        <button
          type="button"
          data-testid="plan-roast-now"
          onClick={() => void onRoastNow()}
          className="fixed right-[4.75rem] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 z-[15] h-14 rounded-[18px] bg-warm text-[16px] font-bold text-on-warm shadow-[0_8px_20px_rgb(247_163_92/0.35)]"
        >
          {t("studio.roastNow")}
        </button>
      )}
      <MiniCurve
        poly={generated.roastPoly}
        events={[timeAtValue(generated.roastPoly, YELLOW_TEMP) ?? 0, generated.firstCrackTime, generated.totalTime].filter((x) => x > 0)}
        stats={[
          formatClock(generated.totalTime),
          `${t("curve.evFc")} ${formatClock(generated.firstCrackTime)}`,
          `${t("studio.dtr")} ${dtrText}`,
        ]}
        visible={(heroGone || Boolean(pinMini)) && active}
        ghost={ghost}
        onOpen={() => stageRef.current?.scrollIntoView({ behavior: smoothBehavior(), block: "start" })}
      />
      </>
    ),
  };
}
