import { lazy, Suspense, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { InteractiveCurve } from "../components/InteractiveCurve";
import { OverlayChart, type OverlayRightAxis } from "../components/RoastChart";
import { OverlayTrackDetails } from "../components/OverlayTrackDetails";
import { Card } from "../../shared/components/ui";
import { expandCurve, formatClock, formatClockFine, rebuildFromAnchors, rorSeries, timeAtValue } from "../lib/curve";
import { defaultIntent, downloadText, YELLOW_TEMP, type RoastIntent } from "../lib/generate";
import { buildOverlayReviewContext } from "../lib/ai/overlayCoach";
import { detectRorEvents } from "../lib/rorEvents";
import { klogRoastDateCandidates, loadSessions, matchSessionToLog, sessionRoastTimes } from "../lib/crackListen/session";
import { parseAlog } from "../lib/alog";
import { parseKlog, type RoastLog } from "../lib/klog";
import { activeZones, encodeKpro, parseKpro, type KproProfile, type Point } from "../../shared/lib/kpro";
import { newSavedId, type SavedProfile } from "../../shared/lib/storage";
import {
  computeDeviationSummary,
  computePhases,
  defaultAlignTemp,
  defaultLevel,
  formatDiffValue,
  PALETTE,
  visibleDiffGroups,
  type OverlayTrack,
} from "../lib/overlay";

async function readFile(file: File): Promise<string> {
  return file.text();
}

const AiPanel = lazy(() => import("../components/AiPanel").then((m) => ({ default: m.AiPanel })));

export default function OverlayPage({
  library,
  tracks,
  setTracks,
  editId,
  setEditId,
  syncLevels,
  setSyncLevels,
  onSaveToLibrary,
  onOpenInGenerate,
  studioIntent,
}: {
  library: SavedProfile[];
  tracks: OverlayTrack[];
  setTracks: Dispatch<SetStateAction<OverlayTrack[]>>;
  editId: string | null;
  setEditId: (id: string | null) => void;
  syncLevels: boolean;
  setSyncLevels: (on: boolean) => void;
  onSaveToLibrary: (item: SavedProfile) => void;
  onOpenInGenerate: (intent: RoastIntent, existingId?: string) => void;
  studioIntent: RoastIntent;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMounted, setAiMounted] = useState(false);
  const [rightAxis, setRightAxis] = useState<OverlayRightAxis>("ror");
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function addFiles(files: FileList | File[]) {
    setError(null);
    const next = [...tracks];
    for (const file of Array.from(files)) {
      const text = await readFile(file);
      const id = `${file.name}-${next.length}`;
      try {
        if (/\.alog$/i.test(file.name)) {
          const log = parseAlog(text, file.name);
          next.push(trackFromLog(id, log, PALETTE[next.length % PALETTE.length]));
        } else if (/\.klog$/i.test(file.name)) {
          const log = parseKlog(text, file.name);
          next.push(trackFromLog(id, log, PALETTE[next.length % PALETTE.length]));
        } else if (/\.kpro$/i.test(file.name)) {
          const profile = parseKpro(text, file.name);
          next.push(trackFromProfile(id, profile, PALETTE[next.length % PALETTE.length]));
        } else {
          setError(t("overlay.useFiles"));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : t("overlay.parseFail"));
      }
    }
    setTracks(next);
    if (next.length > tracks.length) setSelectedId(next[next.length - 1].id);
  }

  async function loadExample(kind: "profiles" | "logs") {
    try {
      if (kind === "profiles") {
        const [a, b] = await Promise.all([
          fetch(`${import.meta.env.BASE_URL}examples/example-profile-a.kpro`).then((r) => r.text()),
          fetch(`${import.meta.env.BASE_URL}examples/example-profile-b.kpro`).then((r) => r.text()),
        ]);
        setTracks([
          trackFromProfile("ex-a", parseKpro(a, "Rwanda_Nordic2.kpro"), PALETTE[0]),
          trackFromProfile("ex-b", parseKpro(b, "Rwanda_Nordic3.kpro"), PALETTE[1]),
        ]);
        setSelectedId("ex-a");
        setEditId("ex-a");
      } else {
        const text = await fetch(`${import.meta.env.BASE_URL}examples/example-align-a.klog`).then((r) => r.text());
        if (!text || text.startsWith("<!")) {
          setError(t("overlay.exampleMissing"));
          return;
        }
        const log = parseKlog(text, "example-align-a.klog");
        setTracks([trackFromLog("ex-log", log, PALETTE[0])]);
        setSelectedId("ex-log");
      }
    } catch {
      setError(t("overlay.exampleFail"));
    }
  }

  const logs = tracks.filter((t) => t.log).map((t) => t.log!);
  const profileTracks = tracks.filter((t) => t.kind === "profile");
  const editTrack = profileTracks.find((t) => t.id === editId) ?? profileTracks[0];
  const editPoly = editTrack ? expandCurve(editTrack.profile.roast) : [];
  const editFcTemp = editTrack ? Number.parseFloat(editTrack.profile.raw.expect_fc ?? "") : NaN;
  const editFcTime = Number.isFinite(editFcTemp) ? (timeAtValue(editPoly, editFcTemp) ?? undefined) : undefined;
  const editYellowTemp = editTrack ? Number.parseFloat(editTrack.profile.raw.expect_colrchange ?? "") : NaN;
  const editYellowTime = timeAtValue(editPoly, Number.isFinite(editYellowTemp) && editYellowTemp > 0 ? editYellowTemp : YELLOW_TEMP) ?? undefined;
  const editEndTime = editPoly[editPoly.length - 1]?.t;
  const editRor = editPoly.length ? rorSeries(editPoly) : [];
  const editLibraryId = editTrack?.id.startsWith("lib-") ? editTrack.id.slice(4) : undefined;
  const editLibraryItem = editLibraryId ? library.find((item) => item.id === editLibraryId) : undefined;
  const overlayBaselines = useRef(new Map<string, Point[]>());
  if (editTrack && !overlayBaselines.current.has(editTrack.id)) {
    overlayBaselines.current.set(
      editTrack.id,
      editTrack.profile.roast.anchors.map((p) => ({ t: p.t, v: p.v })),
    );
  }
  const overlayBaseline = editTrack ? overlayBaselines.current.get(editTrack.id) : undefined;
  const overlayDirty =
    Boolean(editTrack && overlayBaseline) &&
    JSON.stringify(editTrack?.profile.roast.anchors) !== JSON.stringify(overlayBaseline);

  function intentFromEdit(): RoastIntent {
    return {
      ...(editLibraryItem?.intent ?? defaultIntent()),
      name: editLibraryItem?.intent.name ?? editTrack?.profile.name,
      manualAnchors: editTrack?.profile.roast.anchors.map((p) => ({ t: p.t, v: p.v })),
    };
  }

  function savedFromEdit(): SavedProfile | null {
    if (!editTrack) return null;
    const profile = editTrack.profile;
    return {
      id: editLibraryItem?.id ?? newSavedId(),
      name: profile.name,
      favorite: editLibraryItem?.favorite ?? false,
      createdAt: editLibraryItem?.createdAt ?? new Date().toISOString(),
      kproText: encodeKpro(profile),
      intent: intentFromEdit(),
      curveName: editLibraryItem?.curveName ?? profile.name,
    };
  }

  function applyEditAnchors(anchors: Point[]) {
    if (!editTrack) return;
    const roast = rebuildFromAnchors(anchors);
    setTracks((prev) =>
      prev.map((t) => (t.id === editTrack.id ? { ...t, profile: { ...t.profile, roast } } : t)),
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 p-4">
      <Card className="p-5">
        <h2 className="text-[17px] font-semibold">{t("overlay.title")}</h2>
        <p className="mt-1 text-[13px] text-muted">{t("overlay.blurb")}</p>
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card2 px-4 py-6 text-center sm:py-10">
          <input
            type="file"
            accept=".kpro,.klog,.alog"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="text-[15px] font-medium">{t("overlay.drop")}</div>
          <div className="mt-1 text-[13px] text-muted">{t("overlay.orClick")}</div>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-lg bg-card2 px-3 py-2 text-[13px]" onClick={() => void loadExample("profiles")}>
            {t("overlay.exampleProfiles")}
          </button>
          <button type="button" className="rounded-lg bg-card2 px-3 py-2 text-[13px]" onClick={() => void loadExample("logs")}>
            {t("overlay.exampleLog")}
          </button>
          <button
            type="button"
            className="rounded-lg bg-card2 px-3 py-2 text-[13px]"
            onClick={() => {
              setAiMounted(true);
              setAiOpen(true);
            }}
          >
            {t("coach.open")}
          </button>
          {tracks.length > 0 && (
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-[13px] text-red"
              onClick={() => {
                setTracks([]);
                setEditId(null);
                setSelectedId(null);
              }}
            >
              {t("common.clear")}
            </button>
          )}
        </div>
        <div className="mt-4">
          <h3 className="mb-2 text-[13px] font-semibold text-label">{t("overlay.fromLibrary")}</h3>
          {library.length === 0 ? (
            <p className="text-[13px] text-muted">{t("overlay.libraryEmpty")}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {library.map((item) => {
                const loaded = tracks.some((t) => t.id === `lib-${item.id}`);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-card2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="break-words text-[14px] font-medium">{item.curveName}</div>
                      <div className="text-[11px] text-muted">{item.name}</div>
                    </div>
                    <button
                      type="button"
                      disabled={loaded}
                      className="shrink-0 text-[13px] text-blue disabled:text-muted"
                      onClick={() => {
                        try {
                          const profile = parseKpro(item.kproText, `${item.name}.kpro`);
                          const id = `lib-${item.id}`;
                          setTracks((prev) => [
                            ...prev,
                            trackFromProfile(id, { ...profile, name: item.curveName }, PALETTE[prev.length % PALETTE.length]),
                          ]);
                          setSelectedId(id);
                          setEditId(id);
                        } catch (e) {
                          setError(e instanceof Error ? e.message : t("overlay.libFail"));
                        }
                      }}
                    >
                      {loaded ? t("common.added") : t("common.add")}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {error && <p className="mt-2 text-[13px] text-orange">{error}</p>}
      </Card>

      {tracks.length > 0 && (
        <>
          <Card className="p-4">
            <div className="mb-2 flex justify-end">
              <div className="flex rounded-lg bg-card2 p-0.5">
                {(["ror", "fan"] as OverlayRightAxis[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`rounded-md px-2.5 py-1 text-[12px] font-semibold ${
                      rightAxis === id ? "bg-blue text-white" : "text-muted"
                    }`}
                    onClick={() => setRightAxis(id)}
                  >
                    {id === "ror" ? "RoR" : t("overlay.fanAxis")}
                  </button>
                ))}
              </div>
            </div>
            <OverlayChart tracks={tracks} right={rightAxis} />
            <div className="mt-3 flex flex-wrap gap-3 text-[12px] text-muted">
              {tracks.map((track) => (
                <span key={track.id} className="flex items-start gap-2">
                  <i className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: track.color }} />
                  <span className="min-w-0">
                    <span className="text-label">{track.name}</span> {track.log ? t("overlay.solidDashed") : t("overlay.design")}
                    {t(rightAxis === "ror" ? (track.log ? "overlay.rorLog" : "overlay.rorDesign") : "overlay.dottedFan")}
                  </span>
                </span>
              ))}
            </div>
          </Card>

          <OverlayTrackDetails
            tracks={tracks}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              if (tracks.find((t) => t.id === id)?.kind === "profile") setEditId(id);
            }}
          />

          {editTrack && (
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold">{t("overlay.editDesign")}</h3>
                  <p className="mt-1 text-[12px] text-muted">{t("overlay.editHelp")}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={editTrack.id}
                    onChange={(e) => {
                      setEditId(e.target.value);
                      setSelectedId(e.target.value);
                    }}
                    className="rounded-lg bg-card2 px-3 py-2 text-[13px] text-white outline-none"
                  >
                    {profileTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-white"
                    onClick={() => {
                      const item = savedFromEdit();
                      if (!item || !editTrack) return;
                      onSaveToLibrary(item);
                      if (!editTrack.id.startsWith("lib-")) {
                        setTracks((prev) =>
                          prev.map((t) => (t.id === editTrack.id ? { ...t, id: `lib-${item.id}` } : t)),
                        );
                        setEditId(`lib-${item.id}`);
                      }
                      setNotice(t("overlay.savedNotice"));
                    }}
                  >
                    {t("studio.saveLibrary")}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-white"
                    onClick={() => onOpenInGenerate(intentFromEdit(), editLibraryItem?.id)}
                  >
                    {t("overlay.editGenerate")}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-white"
                    onClick={() => onOpenInGenerate(intentFromEdit())}
                  >
                    {t("overlay.useBase")}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-blue px-3 py-2 text-[13px] font-semibold text-white"
                    onClick={() => {
                      const text = encodeKpro(editTrack.profile);
                      downloadText(editTrack.profile.fileName || `${editTrack.name}.kpro`, text);
                    }}
                  >
                    {t("overlay.downloadEdited")}
                  </button>
                </div>
              </div>
              {notice && <p className="mb-2 text-[12px] text-blue">{notice}</p>}
              <InteractiveCurve
                poly={editPoly}
                anchors={editTrack.profile.roast.anchors}
                ror={editRor}
                fan={editTrack ? expandCurve(editTrack.profile.fan) : []}
                yellowTime={editYellowTime}
                fcTime={editFcTime}
                endTime={editEndTime}
                zones={activeZones(editTrack.profile.raw)}
                canReset={overlayDirty}
                onReset={() => {
                  if (!overlayBaseline) return;
                  applyEditAnchors(overlayBaseline.map((p) => ({ t: p.t, v: p.v })));
                }}
                onAnchorsChange={applyEditAnchors}
              />
            </Card>
          )}

          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">{t("overlay.level")}</h3>
              <label className="flex items-center gap-2 text-[13px] text-muted">
                <input type="checkbox" checked={syncLevels} onChange={(e) => setSyncLevels(e.target.checked)} />
                {t("overlay.syncAll")}
              </label>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {tracks.map((t) => (
                <label key={t.id} className="block text-[13px]">
                  <div className="mb-1 flex justify-between">
                    <span>{t.name}</span>
                    <span>{t.level.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.1}
                    value={t.level}
                    className="w-full"
                    onChange={(e) => {
                      const level = Number(e.target.value);
                      setTracks((prev) =>
                        prev.map((x) => (syncLevels || x.id === t.id ? { ...x, level } : x)),
                      );
                    }}
                  />
                </label>
              ))}
            </div>
          </Card>

          <DiffTable tracks={tracks} />

          {logs.map((log) => (
            <LogPanels
              key={log.fileName}
              log={log}
              onUseCrack={(fc) => onOpenInGenerate({ ...studioIntent, expectFc: Math.round(fc * 10) / 10 })}
            />
          ))}
        </>
      )}

      {aiMounted && (
        <Suspense fallback={null}>
          <AiPanel
            open={aiOpen}
            onClose={() => setAiOpen(false)}
            getContext={() => buildOverlayReviewContext(tracks)}
            hasContext={tracks.length > 0}
            baseIntent={editLibraryItem?.intent ?? studioIntent}
            onOpenInGenerate={(next) => onOpenInGenerate(next)}
            onAddGeneratedTrack={(track) => {
              setTracks((prev) => [...prev, track]);
              setSelectedId(track.id);
              if (track.kind === "profile") setEditId(track.id);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

function trackFromProfile(id: string, profile: KproProfile, color: string): OverlayTrack {
  return { id, kind: "profile", color, name: profile.name, profile, level: defaultLevel(profile) };
}

function trackFromLog(id: string, log: RoastLog, color: string): OverlayTrack {
  return {
    id,
    kind: "log",
    color,
    name: log.name,
    profile: log.design,
    log,
    level: defaultLevel(log.design, log),
  };
}

function DiffTable({ tracks }: { tracks: OverlayTrack[] }) {
  const { t } = useI18n();
  const groups = useMemo(() => visibleDiffGroups(tracks), [tracks]);
  if (tracks.length === 0) return null;
  const base = tracks[0];

  return (
    <Card className="overflow-x-auto">
      <div className="flex items-end justify-between gap-3 px-4 pt-4">
        <div>
          <h3 className="text-[15px] font-semibold">{t("overlay.compare")}</h3>
          <p className="mt-1 text-[12px] text-muted">{t("overlay.compareHelp")}</p>
        </div>
      </div>
      <table className="mt-2 w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-line text-muted">
            <th className="px-4 py-3 font-medium">{t("overlay.item")}</th>
            {tracks.map((tr, i) => (
              <th key={tr.id} className="px-4 py-3 font-medium">
                <span className="inline-flex items-center gap-2">
                  <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: tr.color }} />
                  {tr.name}
                  {i === 0 && <span className="text-[11px] text-muted">{t("overlay.baseline")}</span>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map(([group, fields]) => (
            <GroupRows key={group} group={group} fields={fields} tracks={tracks} base={base} />
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function GroupRows({
  group,
  fields,
  tracks,
  base,
}: {
  group: string;
  fields: ReturnType<typeof visibleDiffGroups>[number][1];
  tracks: OverlayTrack[];
  base: OverlayTrack;
}) {
  return (
    <>
      <tr className="bg-card2/60">
        <td colSpan={tracks.length + 1} className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-orange">
          {group}
        </td>
      </tr>
      {fields.map((field) => {
        const baseVal = base.profile.raw[field.key];
        return (
          <tr key={field.key} className="border-b border-line/70">
            <td className="px-4 py-2 text-muted">
              {field.label}
              {field.unit && <span className="ml-1 text-[11px] text-muted">{field.unit}</span>}
            </td>
            {tracks.map((t, i) => {
              const val = t.profile.raw[field.key];
              const differs = i > 0 && (val ?? "") !== (baseVal ?? "");
              return (
                <td key={t.id} className={`px-4 py-2 tabular-nums ${differs ? "bg-orange/10 font-semibold text-orange" : ""}`}>
                  {formatDiffValue(field, val)}
                </td>
              );
            })}
          </tr>
        );
      })}
    </>
  );
}

const ROR_EVENT_LABEL = {
  surge: "overlay.ror.surge",
  crash: "overlay.ror.crash",
  flick: "overlay.ror.flick",
} as const;
const ROR_EVENT_TIP = {
  surge: "overlay.rorTip.surge",
  crash: "overlay.rorTip.crash",
  flick: "overlay.rorTip.flick",
} as const;

function LogPanels({ log, onUseCrack }: { log: RoastLog; onUseCrack: (fcTemp: number) => void }) {
  const { t } = useI18n();
  const phases = computePhases(log);
  const dev = computeDeviationSummary(log);
  const align = defaultAlignTemp(log);
  const rorEvents = useMemo(() => detectRorEvents(log), [log]);
  const listening = useMemo(() => {
    const s = matchSessionToLog(loadSessions(), klogRoastDateCandidates(log.header.roast_date), log.roastEnd);
    return s ? sessionRoastTimes(s) : null;
  }, [log]);
  const row = (label: string, value: string) => (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="p-4">
        <h3 className="mb-2 text-[15px] font-semibold">{t("overlay.phasesOf", { name: log.name })}</h3>
        <dl className="space-y-2 text-[14px]">
          {row(t("overlay.dryEnd"), phases.dryEnd != null ? formatClockFine(phases.dryEnd) : "—")}
          {row("Maillard", phases.maillard != null ? formatClockFine(phases.maillard) : "—")}
          {row("Development", phases.development != null ? formatClockFine(phases.development) : "—")}
          {row("DTR", phases.dtr != null ? `${(phases.dtr * 100).toFixed(1)}%` : "—")}
          {row(t("overlay.roastEnd"), formatClock(log.roastEnd))}
        </dl>
        {log.firstCrack != null && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-[12px] text-muted">{t("overlay.crackAt", { c: align.toFixed(1) })}</p>
            <button
              type="button"
              className="rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-semibold text-blue"
              onClick={() => onUseCrack(align)}
            >
              {t("overlay.useCrack")}
            </button>
          </div>
        )}
      </Card>
      <Card className="p-4">
        <h3 className="mb-2 text-[15px] font-semibold">{t("overlay.deviation")}</h3>
        <dl className="space-y-2 text-[14px]">
          {row(t("overlay.maxAbove"), dev.maxAbove ? `${dev.maxAbove.value.toFixed(2)} °C @ ${formatClock(dev.maxAbove.t)}` : "—")}
          {row(t("overlay.maxBelow"), dev.maxBelow ? `${dev.maxBelow.value.toFixed(2)} °C @ ${formatClock(dev.maxBelow.t)}` : "—")}
          {row(t("overlay.converged"), dev.converged != null ? formatClock(dev.converged) : t("overlay.never"))}
          {row(t("overlay.atEnd"), dev.atEnd != null ? `${dev.atEnd.toFixed(2)} °C` : "—")}
        </dl>
        <p className="mt-2 text-[12px] text-muted">{t("overlay.atEndHint")}</p>
      </Card>
      {listening && (
        <Card className="p-4 md:col-span-2">
          <h3 className="mb-1 text-[15px] font-semibold">{t("overlay.listening")}</h3>
          <p className="text-[13px] text-muted">
            {t("overlay.listeningLine", {
              a: listening.alertS != null ? formatClock(listening.alertS) : "—",
              m: listening.markS != null ? formatClock(listening.markS) : "—",
              r: log.firstCrack != null ? formatClock(log.firstCrack) : "—",
            })}
          </p>
        </Card>
      )}
      <Card className="p-4 md:col-span-2">
        <h3 className="mb-2 text-[15px] font-semibold">{t("overlay.rorEvents")}</h3>
        {rorEvents.length === 0 ? (
          <p className="text-[13px] text-muted">{t("overlay.rorNone")}</p>
        ) : (
          <ul className="space-y-3 text-[13px]">
            {rorEvents.map((e) => (
              <li key={e.kind}>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold">
                    {t(ROR_EVENT_LABEL[e.kind])} {formatClock(e.tStart)}–{formatClock(e.tEnd)}
                    {e.kind !== "surge" && e.fcSource === "expected" ? ` ${t("overlay.rorEstCrack")}` : ""}
                  </span>
                  <span>{`${e.kind === "crash" ? "−" : "+"}${e.magnitude.toFixed(1)} °C/min`}</span>
                </div>
                <p className="mt-0.5 text-muted">{t(ROR_EVENT_TIP[e.kind])}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
