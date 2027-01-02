import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { InteractiveCurve } from "../components/InteractiveCurve";
import type { ModeSlots } from "./types";
import { OverlayPanes } from "../components/OverlayPanes";
import { Short } from "../../shared/components/Short";
import { Phase } from "../../shared/components/Phase";
import { useIsLg } from "../../shared/hooks/useMediaQuery";
import { reviewTiles } from "../lib/reviewTiles";
import { OverlayTrackDetails } from "../components/OverlayTrackDetails";
import { Button, Card, Segmented } from "../../shared/components/ui";
import { expandCurve, formatClock, formatClockFine, rebuildFromAnchors, rorSeries, timeAtValue } from "../lib/curve";
import { defaultIntent, downloadText, YELLOW_TEMP, type RoastIntent } from "../lib/generate";
import { overlayAttachment } from "../lib/ai/attachments";
import type { CoachAttachment } from "../../shared/lib/ai/chatStore";
import { detectRorEvents } from "../lib/rorEvents";
import { klogRoastDateCandidates, loadSessions, matchSessionToLog, sessionRoastTimes } from "../lib/crackListen/session";
import { parseAlog } from "../lib/alog";
import { parseKlog, type RoastLog } from "../lib/klog";
import { activeZones, encodeKpro, parseKpro, type Point } from "../../shared/lib/kpro";
import { hasCurve, newSavedId, type SavedProfile } from "../../shared/lib/storage";
import {
  computeDeviationSummary,
  computePhases,
  defaultAlignTemp,
  formatDiffValue,
  PALETTE,
  summarizeOverlayTrack,
  trackFromLog,
  trackFromProfile,
  visibleDiffGroups,
  type OverlayTrack,
} from "../lib/overlay";

async function readFile(file: File): Promise<string> {
  return file.text();
}


export function useReviewMode({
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
  onAskCoach,
  ghost,
  onOpenLibrary,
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
  /** Open a new Coach chat with this comparison attached. */
  onAskCoach: (attachment: CoachAttachment) => void;
  ghost?: Point[] | null;
  /** Opens the Library layer (empty state). */
  onOpenLibrary: () => void;
}): ModeSlots {
  const { t, locale } = useI18n();
  const [error, setError] = useState<string | null>(null);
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

  const lg = useIsLg();
  const [openPhase, setOpenPhase] = useState<"load" | "tracks" | "edit" | "compare" | "logs" | null>(() =>
    tracks.length === 0 ? "load" : null,
  );
  const [tab, setTab] = useState<"tracks" | "edit" | "compare">("tracks");
  const toggle = (id: NonNullable<typeof openPhase>) => setOpenPhase((cur) => (cur === id ? null : id));
  const showEdit = tab === "edit" && editTrack != null;
  const summaries = tracks.map((tr) => summarizeOverlayTrack(tr));
  const plannedStats = summaries.find((_, i) => !tracks[i].log)?.stats ?? null;
  const actualStats = summaries.find((_, i) => tracks[i].log)?.stats ?? null;
  const tiles = reviewTiles(plannedStats, actualStats, {
    fc: t("studio.fcTime"),
    drop: t("studio.drop"),
    total: t("studio.totalTime"),
    dtr: t("studio.dtr"),
  });

  const chart = (
    <Card className={`flex flex-col p-3 ${lg ? "min-h-0 flex-1" : ""}`}>
      {tracks.length === 0 ? (
        <div className="flex min-h-48 flex-1 flex-col items-center justify-center text-center">
          <div className="text-[15px] font-medium">{t("review.pickFromLibrary")}</div>
          <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={onOpenLibrary}>
            {t("review.openLibrary")}
          </Button>
        </div>
      ) : (
        <>
          {showEdit && editTrack ? (
              <InteractiveCurve
                fill={lg}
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
          ) : (
            <div className={lg ? "flex min-h-0 flex-1 flex-col" : "flex h-[360px] flex-col"}>
              <OverlayPanes tracks={tracks} ghost={ghost} />
            </div>
          )}
        </>
      )}
    </Card>
  );

  const tabs = tracks.length > 0 && (
    <Segmented
      size="sm"
      className="mb-3"
      value={tab === "edit" && !editTrack ? "tracks" : tab}
      options={[
        ["tracks", t("review.tabTracks")],
        ...(editTrack ? ([["edit", t("review.tabEdit")]] as const) : []),
        ["compare", t("review.tabCompare")],
      ]}
      onChange={setTab}
    />
  );
  const curTab = tab === "edit" && !editTrack ? "tracks" : tab;

  const side = (
    <>
      {tabs}
      {(tracks.length === 0 || curTab === "tracks") && (
      <Phase
        tone="blue"
        fixed={lg}
        title={t("overlay.phaseLoad")}
        summary={tracks.map((x) => x.name).join(" · ")}
        explain={{ title: t("overlay.title"), body: t("overlay.blurb") }}
        open={lg || openPhase === "load"}
        onToggle={() => toggle("load")}
      >
        <div>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card2 px-4 py-6 text-center sm:py-10">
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
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadExample("profiles")}>
            {t("overlay.exampleProfiles")}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadExample("logs")}>
            {t("overlay.exampleLog")}
          </Button>
          <Button
            type="button"
            variant="secondary" size="sm"
            disabled={tracks.length === 0}
            onClick={() => onAskCoach(overlayAttachment(tracks, t("coach.label.overlay", { n: tracks.length })))}
          >
            {t("coach.askOverlay")}
          </Button>
          {tracks.length > 0 && (
            <Button
              type="button"
              variant="ghost" size="sm" className="text-red"
              onClick={() => {
                setTracks([]);
                setEditId(null);
                setSelectedId(null);
              }}
            >
              {t("common.clear")}
            </Button>
          )}
        </div>
        <div className="mt-4">
          <h3 className="mb-2 text-[13px] font-semibold text-label">{t("overlay.fromLibrary")}</h3>
          {!library.some(hasCurve) ? (
            <div className="text-[13px] text-muted"><Short text={t("overlay.libraryEmpty")} title={t("overlay.fromLibrary")} max={80} /></div>
          ) : (
            <div className="flex flex-col gap-2">
              {library.filter(hasCurve).map((item) => {
                const loaded = tracks.some((t) => t.id === `lib-${item.id}`);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-card2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="break-words text-[14px] font-medium">{item.curveName}</div>
                      <div className="text-[11px] text-muted">
                        {new Date(item.roastedOn ? `${item.roastedOn}T12:00:00` : item.createdAt).toLocaleDateString(locale === "es" ? "es" : "en")}
                      </div>
                    </div>
                    <Button
                      type="button"
                      disabled={loaded}
                      variant="ghost" size="sm" className="shrink-0"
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
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {error && <p className="mt-2 text-[13px] text-orange">{error}</p>}
        </div>
      </Phase>
      )}

      {tracks.length > 0 && (
        <>
          {curTab === "tracks" && (
          <Phase
            tone="orange"
            fixed={lg}
            title={t("overlay.onBoard")}
            summary={tracks.map((x) => `${x.name} L${x.level.toFixed(1)}`).join(" · ")}
            explain={{ title: t("overlay.onBoard"), body: t("overlay.onBoardHelp") }}
            open={lg || openPhase === "tracks"}
            onToggle={() => toggle("tracks")}
          >
            <div className="space-y-4">
              <OverlayTrackDetails
                tracks={tracks}
                selectedId={selectedId}
                onSelect={(id) => {
                  setSelectedId(id);
                  if (tracks.find((t) => t.id === id)?.kind === "profile") setEditId(id);
                }}
              />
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
            </div>
          </Phase>
          )}

          {editTrack && curTab === "edit" && (
            <Phase
              tone="purple"
              fixed
              title={t("overlay.editDesign")}
              summary={editTrack.name}
              explain={{ title: t("overlay.editDesign"), body: t("overlay.editHelp") }}
              open
              onToggle={() => {}}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={editTrack.id}
                    onChange={(e) => {
                      setEditId(e.target.value);
                      setSelectedId(e.target.value);
                    }}
                    className="rounded-lg bg-card2 px-3 py-2 text-[13px] text-fg outline-none"
                  >
                    {profileTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="secondary" size="sm"
                    onClick={() => {
                      const item = savedFromEdit();
                      if (!item || !editTrack) return;
                      onSaveToLibrary(item);
                      // A new entry was made (also when this one was deleted): later saves go to it.
                      if (!editLibraryItem) {
                        setTracks((prev) =>
                          prev.map((t) => (t.id === editTrack.id ? { ...t, id: `lib-${item.id}` } : t)),
                        );
                        setEditId(`lib-${item.id}`);
                      }
                      setNotice(t("overlay.savedNotice"));
                    }}
                  >
                    {t("studio.saveLibrary")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary" size="sm"
                    onClick={() => onOpenInGenerate(intentFromEdit(), editLibraryItem?.id)}
                  >
                    {t("overlay.editGenerate")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary" size="sm"
                    onClick={() => onOpenInGenerate(intentFromEdit())}
                  >
                    {t("overlay.useBase")}
                  </Button>
                  <Button
                    type="button"
                    variant="primary" size="sm"
                    onClick={() => {
                      const text = encodeKpro(editTrack.profile);
                      downloadText(editTrack.profile.fileName || `${editTrack.name}.kpro`, text);
                    }}
                  >
                    {t("overlay.downloadEdited")}
                  </Button>
                </div>
              {notice && <div className="mb-2 text-[12px] text-accent-ink"><Short text={notice} title={t("overlay.editDesign")} max={60} /></div>}
              </div>
            </Phase>
          )}

          {curTab === "compare" && (
          <Phase
            tone="teal"
            fixed
            title={t("overlay.compare")}
            explain={{ title: t("overlay.compare"), body: t("overlay.compareHelp") }}
            open
            onToggle={() => {}}
          >
            <DiffTable tracks={tracks} />
          </Phase>
          )}

          {logs.length > 0 && curTab === "compare" && (
            <Phase
              tone="green"
              fixed
              title={t("overlay.phaseLogs")}
              summary={logs.map((l) => l.name).join(" · ")}
              open
              onToggle={() => {}}
            >
          {logs.map((log) => (
            <LogPanels
              key={log.fileName}
              log={log}
              onUseCrack={(fc) => onOpenInGenerate({ ...studioIntent, expectFc: Math.round(fc * 10) / 10 })}
            />
          ))}
            </Phase>
          )}
        </>
      )}
    </>
  );

  return { panel: <div className="space-y-4">{side}</div>, tiles: tracks.length > 0 ? tiles : [], wholeTiles: tracks.length > 0, chart };
}

function DiffTable({ tracks }: { tracks: OverlayTrack[] }) {
  const { t } = useI18n();
  const groups = useMemo(() => visibleDiffGroups(tracks), [tracks]);
  if (tracks.length === 0) return null;
  const base = tracks[0];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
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
    </div>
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
            <Button variant="secondary" size="sm" onClick={() => onUseCrack(align)}>
              {t("overlay.useCrack")}
            </Button>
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
        <div className="mt-2 text-[12px] text-muted"><Short text={t("overlay.atEndHint")} title={t("overlay.atEnd")} max={80} /></div>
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
                <div className="mt-0.5 text-muted">
                  <Short text={t(ROR_EVENT_TIP[e.kind])} title={t(ROR_EVENT_LABEL[e.kind])} max={80} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
