import { createPortal } from "react-dom";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSuppressCoachFab } from "../../shared/hooks/coachFabGate";
import { Card } from "../../shared/components/ui";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { createAudioListener, holdWakeLock, ListenError, vibrateAlert, type AudioListener } from "../lib/crackListen/audio";
import { createCrackDetector, DETECTOR_VERSION, type CrackDetector, type DetectorState } from "../lib/crackListen/detector";
import { armAtFor, developmentNow, planFromProfile, shortDevelopmentS, type RoastPlan } from "../lib/crackListen/plan";
import {
  createTraceRecorder,
  exportSessionJson,
  saveSession,
  type ListenSession,
} from "../lib/crackListen/session";
import { expandCurve, formatClock } from "../lib/curve";
import { defaultIntent, downloadText } from "../lib/generate";
import { buildLiveContext, type LiveEvent, type LiveEventKind } from "../lib/ai/coachContext";
import { isAiConfigured, resolveCoachTransport } from "../lib/ai/coachTransport";
import { liveAttachment } from "../lib/ai/attachments";
import type { CoachAttachment, CoachMessage } from "../../shared/lib/ai/chatStore";
import type { OverlayCoachChatTurn } from "../lib/ai/overlayCoach";
import { createLiveCommentary } from "../lib/ai/liveCommentary";
import { parseCoachReply } from "../lib/ai/overlayCoach";
import { parseKpro, type KproProfile } from "../../shared/lib/kpro";
import type { RoastRecord, SavedProfile } from "../../shared/lib/storage";
import type { RoastLog } from "../lib/klog";
import { LiveImport } from "../components/LiveImport";
import { isReplayEnabled, LiveMonitorPanel } from "../components/LiveMonitorPanel";
import { chartTheme } from "../lib/chartTheme";

const AiPanel = lazy(() => import("../components/AiPanel").then((m) => ({ default: m.AiPanel })));

const AI_LIVE_KEY = "kaffe.ai.liveCommentary";

/** A profile handed in from Studio ("Roast this now"). */
export interface LivePreset {
  key: string;
  name: string;
  kproText: string;
  /** Library item this profile came from, so the roast can be stored with it. */
  libraryId?: string;
}

type Stage = "idle" | "started" | "charged" | "marked" | "done";
type MicState = "off" | "on" | "denied" | "nomic" | "unsupported" | "other";

const STUDIO_ID = "__preset";
const NONE_ID = "";

function parse(text: string, name: string): KproProfile | null {
  try {
    return parseKpro(text, `${name}.kpro`);
  } catch {
    return null;
  }
}

function openAlert(s: ListenSession | null) {
  const open = s?.alerts.filter((a) => a.outcome === "open");
  return open?.length ? open[open.length - 1] : undefined;
}

const pct = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);

interface Summary {
  markS: number | null;
  alertS: number | null;
  stopS: number;
  dtr: number | null;
  ccS: number | null;
  session: ListenSession;
  runStartMs: number;
  libraryId: string | undefined;
  record: RoastRecord;
}

export default function LivePage({
  library,
  preset,
  onOpenOverlay,
  onCompare,
  onRecordRoast,
  onAlert,
  onSnapshot,
  onContinueInCoach,
  visible = true,
  onShow,
}: {
  library: SavedProfile[];
  preset: LivePreset | null;
  onOpenOverlay: () => void;
  /** Open the Overlay with the plan (profile) and the imported log as two tracks. */
  onCompare: (plan: KproProfile | null, log: RoastLog) => void;
  /** Store a roast record (your FC mark, end, DTR) with a Library entry. */
  onRecordRoast: (libraryId: string, record: RoastRecord) => void;
  /** An alert fired: bring the Live screen to the front (it may be hidden behind another tab). */
  onAlert?: () => void;
  /** The roast just ended: a snapshot the Coach tab can attach ("Last live session"). */
  onSnapshot?: (attachment: CoachAttachment) => void;
  /** Save the live thread and a live snapshot as a Coach chat and open it. */
  onContinueInCoach?: (attachments: CoachAttachment[], messages: CoachMessage[]) => void;
  /** False while another screen is in front: the page stays mounted (and listening), so it shows a bar to return or stop. */
  visible?: boolean;
  /** Bring the Live screen to the front (from the listening bar). */
  onShow?: () => void;
}) {
  const { t, locale } = useI18n();
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;
  const onSnapshotRef = useRef(onSnapshot);
  onSnapshotRef.current = onSnapshot;
  const onRecordRef = useRef(onRecordRoast);
  onRecordRef.current = onRecordRoast;
  const [profileId, setProfileId] = useState<string>(preset ? STUDIO_ID : NONE_ID);
  const [stage, setStage] = useState<Stage>("idle");
  // The floating coach stays out of the way while a roast is being recorded.
  useSuppressCoachFab(stage !== "idle" && stage !== "done");
  const [mic, setMic] = useState<MicState>("off");
  const [now, setNow] = useState(() => Date.now());
  const [alertAt, setAlertAt] = useState<number | null>(null);
  const [det, setDet] = useState<DetectorState | null>(null);
  const [level, setLevel] = useState(0);
  const [popTimes, setPopTimes] = useState<number[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMounted, setAiMounted] = useState(false);
  const aiConfigured = isAiConfigured();
  const [commentaryOn, setCommentaryOn] = useState(() => {
    try {
      return localStorage.getItem(AI_LIVE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [note, setNote] = useState<{ event: LiveEventKind; text: string } | null>(null);
  const events = useRef<LiveEvent[]>([]);
  /** The coach thread typed in the panel, and the automatic notes, kept to hand over to the Coach tab. */
  const panelTurns = useRef<OverlayCoachChatTurn[]>([]);
  /** When each panel turn first appeared (turns only grow), so the hand-off to Coach keeps the real order. */
  const panelStamps = useRef<number[]>([]);
  const notes = useRef<CoachMessage[]>([]);

  // When Studio hands over a new profile, select it.
  const presetKey = preset?.key;
  useEffect(() => {
    if (presetKey && stage === "idle") setProfileId(STUDIO_ID);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKey]);

  const profile = useMemo(() => {
    if (profileId === STUDIO_ID && preset) return parse(preset.kproText, preset.name);
    const item = library.find((p) => p.id === profileId);
    return item ? parse(item.kproText, item.name) : null;
  }, [profileId, preset, library]);
  const plan = useMemo(() => (profile ? planFromProfile(profile) : null), [profile]);
  const curve = useMemo(() => (profile ? expandCurve(profile.roast) : []), [profile]);
  const profileName = profile?.name;

  // Mutable run state; the screen reads it on a 250 ms tick.
  const run = useRef({
    startedMs: 0,
    chargeMs: null as number | null,
    ccMarkMs: null as number | null,
    fcMarkMs: null as number | null,
    session: null as ListenSession | null,
    detector: null as CrackDetector | null,
    listener: null as AudioListener | null,
    trace: createTraceRecorder(),
    pops: [] as number[],
    level: 0,
    release: null as null | (() => void),
  });

  const sinceStart = () => (Date.now() - run.current.startedMs) / 1000;

  const liveContext = () => {
    const r = run.current;
    const st: string = stageRef.current;
    const elapsed = r.chargeMs != null && st !== "idle" ? (Date.now() - r.chargeMs) / 1000 : null;
    return buildLiveContext({ profileName, plan, curve, stage: st, elapsedS: elapsed, events: events.current });
  };
  const liveContextRef = useRef(liveContext);
  liveContextRef.current = liveContext;
  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;
  const commentaryOnRef = useRef(commentaryOn);
  commentaryOnRef.current = commentaryOn && aiConfigured;
  const tRef = useRef({ t, locale });
  tRef.current = { t, locale };
  // Commentary fires only from the four event handlers below (never the per-second tick) and never throws.
  const commentary = useRef(
    createLiveCommentary({
      enabled: () => commentaryOnRef.current,
      ask: async (event) => {
        const transport = await resolveCoachTransport();
        if (!transport) throw new Error("no AI");
        const { t: tr } = tRef.current;
        const raw = await transport.ask({
          question: tr("live.ai.ask", { event: tr(`live.ai.event.${event}` as MessageKey) }),
          context: liveContextRef.current(),
          intent: defaultIntent(),
          history: [],
          task: "commentary",
        });
        return parseCoachReply(raw).feedback;
      },
      onComment: (event, text) => {
        notes.current.push({ role: "assistant", content: text, at: Date.now() });
        setNote({ event, text });
      },
    }),
  ).current;
  const noteEvent = (kind: LiveEventKind, tS: number) => {
    events.current.push({ kind, tS });
    void commentary.fire(kind);
  };

  const persist = useCallback(() => {
    const r = run.current;
    if (!r.session) return;
    r.session.trace = r.trace.snapshot();
    saveSession(r.session);
  }, []);

  const releaseAll = useCallback(() => {
    const r = run.current;
    r.listener?.stop();
    r.listener = null;
    r.detector = null;
    r.release?.();
    r.release = null;
  }, []);

  useEffect(() => releaseAll, [releaseAll]);

  // Keep the screen awake while live; browsers drop the lock when the tab is hidden.
  useEffect(() => {
    if (stage === "idle" || stage === "done") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        run.current.release?.();
        void holdWakeLock().then((rel) => (run.current.release = rel));
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [stage]);

  // UI tick and periodic save.
  useEffect(() => {
    if (stage === "idle" || stage === "done") return;
    let n = 0;
    const id = setInterval(() => {
      const r = run.current;
      setNow(Date.now());
      setDet(r.detector ? r.detector.state() : null);
      setLevel(r.level);
      const tt = sinceStart();
      setPopTimes(r.pops.filter((p) => p > tt - 60));
      if (++n % 40 === 0) persist();
    }, 250);
    return () => clearInterval(id);
  }, [stage, persist]);

  async function start() {
    const r = run.current;
    r.trace = createTraceRecorder();
    r.pops = [];
    r.level = 0;
    r.chargeMs = null;
    r.ccMarkMs = null;
    r.fcMarkMs = null;
    setSummary(null);
    setAlertAt(null);
    setNote(null);
    events.current = [];
    notes.current = [];
    commentary.reset();
    const detector = createCrackDetector({ armAt: armAtFor(null, null) });
    r.detector = detector;
    const listener = createAudioListener((f) => {
      r.level = f.rms;
      r.trace.add(f);
      for (const ev of detector.push(f)) {
        if (ev.type === "pop") r.pops.push(ev.t);
        else {
          r.session?.alerts.push({ t: ev.t, at: new Date().toISOString(), outcome: "open" });
          setAlertAt(ev.t);
          onAlertRef.current?.();
          r.listener?.beep();
          vibrateAlert();
          persist();
        }
      }
    });
    let micState: MicState = "on";
    try {
      await listener.start();
      r.listener = listener;
    } catch (e) {
      listener.stop();
      micState = e instanceof ListenError ? e.code : "other";
      r.detector = null;
    }
    setMic(micState);
    r.startedMs = Date.now();
    r.session = {
      id: crypto.randomUUID(),
      startedAt: new Date(r.startedMs).toISOString(),
      profileName,
      expectedFcS: plan?.fcS ?? undefined,
      expectedFcTemp: plan?.fcTemp ?? undefined,
      alerts: [],
      marks: [],
      trace: [],
      detector: DETECTOR_VERSION,
    };
    void holdWakeLock().then((rel) => (r.release = rel));
    setNow(Date.now());
    setStage("started");
    persist();
  }

  function charge() {
    const r = run.current;
    r.chargeMs = Date.now();
    if (r.session) r.session.chargeAt = new Date(r.chargeMs).toISOString();
    r.detector?.setArmAt(armAtFor(sinceStart(), plan?.fcS ?? null));
    setNow(r.chargeMs);
    setStage("charged");
    noteEvent("charge", 0);
    persist();
  }

  function markCc() {
    const r = run.current;
    if (r.chargeMs == null || r.ccMarkMs != null) return;
    r.ccMarkMs = Date.now();
    setNow(r.ccMarkMs);
    noteEvent("dryEnd", (r.ccMarkMs - r.chargeMs) / 1000);
  }

  function mark(source: "alert" | "manual") {
    const r = run.current;
    const nowMs = Date.now();
    r.session?.marks.push({ t: sinceStart(), at: new Date(nowMs).toISOString(), source });
    const open = openAlert(r.session);
    if (open) open.outcome = "marked";
    if (r.chargeMs != null && r.fcMarkMs == null) {
      r.fcMarkMs = nowMs;
      setStage("marked");
      noteEvent("firstCrack", (nowMs - r.chargeMs) / 1000);
    }
    if (r.fcMarkMs != null) r.detector?.stop();
    else if (source === "alert" || open) r.detector?.dismiss();
    setAlertAt(null);
    persist();
  }

  function notCrack() {
    const open = openAlert(run.current.session);
    if (open) open.outcome = "dismissed";
    run.current.detector?.dismiss();
    setAlertAt(null);
    persist();
  }

  function finish() {
    const r = run.current;
    const stopMs = Date.now();
    persist();
    const session = r.session!;
    const roastS = r.chargeMs != null ? (stopMs - r.chargeMs) / 1000 : 0;
    const markS = r.fcMarkMs != null && r.chargeMs != null ? (r.fcMarkMs - r.chargeMs) / 1000 : null;
    const offset = r.chargeMs != null ? (r.chargeMs - r.startedMs) / 1000 : 0;
    const alert = session.alerts[0];
    const dtr = markS != null && roastS > 0 ? (roastS - markS) / roastS : null;
    const ccS = r.ccMarkMs != null && r.chargeMs != null ? (r.ccMarkMs - r.chargeMs) / 1000 : null;
    const record: RoastRecord = {
      id: session.id,
      at: session.startedAt,
      fcS: markS ?? undefined,
      fcSource: markS != null ? (session.marks[0]?.source === "alert" ? "mic" : "manual") : undefined,
      ccS: ccS ?? undefined,
      endS: roastS || undefined,
      dtr: dtr ?? undefined,
    };
    const libraryId =
      profileId === STUDIO_ID ? preset?.libraryId : library.some((p) => p.id === profileId) ? profileId : undefined;
    if (libraryId) onRecordRef.current(libraryId, record);
    setSummary({
      markS,
      alertS: alert ? alert.t - offset : null,
      stopS: roastS,
      dtr,
      ccS,
      session,
      runStartMs: r.startedMs,
      libraryId,
      record,
    });
    releaseAll();
    setAlertAt(null);
    setMic("off");
    setStage("done");
    if (r.chargeMs != null) noteEvent("roastEnd", roastS);
    onSnapshotRef.current?.(
      liveAttachment(
        buildLiveContext({ profileName, plan, curve, stage: "done", elapsedS: r.chargeMs != null ? roastS : null, events: events.current }),
        tRef.current.t("coach.label.live"),
      ),
    );
  }

  function abort() {
    persist();
    releaseAll();
    setAlertAt(null);
    setMic("off");
    setStage("idle");
  }

  const r = run.current;
  const roastS = r.chargeMs != null && stage !== "done" ? Math.max(0, (now - r.chargeMs) / 1000) : 0;
  const markS = r.fcMarkMs != null && r.chargeMs != null ? (r.fcMarkMs - r.chargeMs) / 1000 : null;
  const charged = stage === "charged" || stage === "marked";
  // Hidden behind another screen while a roast runs: the mic is still on, so say so and offer a way back or out.
  const awayBar =
    !visible && stage !== "idle" && stage !== "done"
      ? createPortal(
          <div
            role="status"
            className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-card2 px-3 py-2 text-[13px] text-white shadow-lg ring-1 ring-line"
          >
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t("live.listeningAway")}</span>
            <button type="button" onClick={() => onShow?.()} className="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-blue">
              {t("live.open")}
            </button>
            <button type="button" onClick={abort} className="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-red">
              {t("live.stopListening")}
            </button>
          </div>,
          document.body,
        )
      : null;

  let phaseKey: MessageKey = "live.phase.preheat";
  if (charged) {
    if (markS != null) phaseKey = "live.phase.development";
    else if (plan?.yellowS == null) phaseKey = "live.phase.roasting";
    else if (roastS < plan.yellowS) phaseKey = "live.phase.drying";
    else phaseKey = "live.phase.maillard";
  }
  let fcLine: string | null = null;
  if (charged && markS == null && plan?.fcS != null) {
    fcLine =
      roastS < plan.fcS
        ? t("live.fcIn", { t: formatClock(plan.fcS - roastS) })
        : t("live.fcPast", { t: formatClock(roastS - plan.fcS) });
  }
  const ccS = r.ccMarkMs != null && r.chargeMs != null ? (r.ccMarkMs - r.chargeMs) / 1000 : null;
  const shortDev = plan ? shortDevelopmentS(plan, markS) : null;
  const dev = markS != null ? developmentNow(roastS, markS, plan?.targetDtr ?? null) : null;

  const primary: Record<Exclude<Stage, "done">, { label: MessageKey; action: () => void; tone: string }> = {
    idle: { label: "live.start", action: () => void start(), tone: "bg-blue" },
    started: { label: "live.charge", action: charge, tone: "bg-green" },
    charged: { label: "live.markFc", action: () => mark("manual"), tone: "bg-orange" },
    marked: { label: "live.done", action: finish, tone: "bg-red" },
  };

  const micText: Record<MicState, MessageKey> = {
    off: "live.micOff",
    on: "live.micOff",
    denied: "live.micDenied",
    nomic: "live.micNone",
    unsupported: "live.micUnsupported",
    other: "live.micOff",
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
      {awayBar}
      {stage === "idle" || stage === "done" ? (
        <Card className="space-y-3 p-4">
          <h2 className="text-[17px] font-semibold">{t("live.title")}</h2>
          <p className="text-[13px] text-muted">{t("live.blurb")}</p>
          <label className="block text-[13px] text-muted">
            {t("live.profile")}
            <select
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg bg-card2 px-3 text-[15px] text-white"
            >
              <option value={NONE_ID}>{t("live.noProfile")}</option>
              {preset && <option value={STUDIO_ID}>{t("live.fromStudio", { name: preset.name })}</option>}
              {library.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.curveName || p.name}
                </option>
              ))}
            </select>
          </label>
          {plan?.fcS != null && (
            <p className="text-[13px] text-label">
              {t("live.expected", { t: formatClock(plan.fcS), c: plan.fcTemp?.toFixed(0) ?? "—" })}
              {plan.endS != null && ` · ${t("live.planEnd", { t: formatClock(plan.endS) })}`}
              {plan.targetDtr != null && ` · ${t("live.targetDtr", { p: (plan.targetDtr * 100).toFixed(0) })}`}
            </p>
          )}
          {shortDev != null && <p className="text-[13px] font-semibold text-orange">{t("live.shortDev", { s: Math.round(shortDev) })}</p>}
          {profile && plan?.fcS == null && <p className="text-[13px] text-orange">{t("live.noFcPlan")}</p>}
          {aiConfigured && (
            <label className="flex items-start gap-2 text-[13px] text-label">
              <input
                type="checkbox"
                className="mt-1"
                checked={commentaryOn}
                onChange={(e) => {
                  setCommentaryOn(e.target.checked);
                  try {
                    localStorage.setItem(AI_LIVE_KEY, e.target.checked ? "1" : "0");
                  } catch {
                    /* storage unavailable */
                  }
                }}
              />
              <span>
                {t("live.ai.toggle")}
                <span className="block text-[12px] text-muted">{t("live.ai.hint")}</span>
              </span>
            </label>
          )}
        </Card>
      ) : null}

      {stage === "idle" && isReplayEnabled() && <LiveMonitorPanel profile={profile} />}

      {stage !== "idle" && stage !== "done" && (
        <Card className="p-5 text-center">
          <div className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t(phaseKey)}</div>
          <div className="text-[88px] font-bold leading-none tabular-nums sm:text-[112px]" aria-live="off">
            {charged ? formatClock(roastS) : "0:00"}
          </div>
          {fcLine && <div className="mt-2 text-[17px] font-semibold text-orange">{fcLine}</div>}
          {!charged && <div className="mt-2 text-[15px] text-label">{t("live.hint.started")}</div>}
          {charged && shortDev != null && (
            <div role="alert" className="mt-3 rounded-lg bg-orange px-3 py-2 text-[14px] font-semibold text-black">
              {t("live.shortDev", { s: Math.round(shortDev) })}
            </div>
          )}
          {dev && (
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div>
                <dt className="text-[11px] text-muted">{t("live.dev")}</dt>
                <dd className="text-[24px] font-semibold tabular-nums">{formatClock(dev.devS)}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">{t("live.dtr")}</dt>
                <dd className="text-[24px] font-semibold tabular-nums">{pct(dev.dtr)}</dd>
                {plan?.targetDtr != null && (
                  <dd className="text-[11px] text-muted">{t("live.target", { p: pct(plan.targetDtr) })}</dd>
                )}
              </div>
              <div>
                <dt className="text-[11px] text-muted">{t("live.endAbout")}</dt>
                <dd className="text-[24px] font-semibold tabular-nums">
                  {dev.endS != null ? formatClock(dev.endS) : "—"}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      )}

      {stage !== "done" && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={primary[stage].action}
            className={`min-h-16 w-full rounded-2xl px-4 py-4 text-[22px] font-bold text-white ${primary[stage].tone}`}
          >
            {t(primary[stage].label)}
          </button>
          {charged && ccS == null && (
            <button
              type="button"
              onClick={markCc}
              className="min-h-12 w-full rounded-xl bg-card2 px-4 text-[16px] font-semibold text-white"
            >
              {t("live.markCc")}
            </button>
          )}
          {stage !== "idle" && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={abort}
                className="min-h-11 rounded-lg px-4 text-[14px] font-semibold text-red ring-1 ring-line"
              >
                {t("live.stopListening")}
              </button>
            </div>
          )}
        </div>
      )}

      {note && (
        <Card className="px-4 py-3">
          <div className="text-[12px] text-muted">
            {t("live.ai.title")} · {t(`live.ai.event.${note.event}` as MessageKey)}
          </div>
          <p className="mt-1 text-[14px] text-label">{note.text}</p>
        </Card>
      )}

      {stage !== "idle" && stage !== "done" && (
        <>
          {plan && <Timeline plan={plan} nowS={charged ? roastS : null} ccS={ccS} fcS={markS} />}
          {plan && curve.length > 1 && <PlanChart curve={curve} plan={plan} nowS={charged ? roastS : null} markS={markS} />}
          <MicStrip
            on={mic === "on"}
            offText={t(micText[mic])}
            state={det}
            level={level}
            pops={popTimes}
            tNow={sinceStart()}
            clockOffset={r.chargeMs != null ? (r.chargeMs - r.startedMs) / 1000 : 0}
          />
        </>
      )}

      {stage === "done" && summary && (
        <Card className="space-y-3 p-4">
          <h2 className="text-[17px] font-semibold">{t("live.summary")}</h2>
          <dl className="space-y-2 text-[15px]">
            {(
              [
                ["live.sumMark", summary.markS != null ? formatClock(summary.markS) : "—"],
                ["live.sumAlert", summary.alertS != null ? formatClock(summary.alertS) : "—"],
                ["live.sumStop", formatClock(summary.stopS)],
                ["live.sumDtr", pct(summary.dtr)],
              ] as [MessageKey, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-muted">{t(k)}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {summary.ccS != null && (
            <p className="text-[13px] text-muted">{t("live.sumCc", { t: formatClock(summary.ccS) })}</p>
          )}
          <button
            type="button"
            onClick={onOpenOverlay}
            className="min-h-11 w-full rounded-xl bg-card2 px-4 text-[14px] font-semibold text-white"
          >
            {t("live.openOverlay")}
          </button>
          <button
            type="button"
            onClick={() => downloadText(`kaffe-live-${summary.session.startedAt.slice(0, 16)}.json`, exportSessionJson(summary.session), "application/json")}
            className="min-h-11 w-full rounded-xl bg-card2 px-4 text-[14px] font-semibold text-white"
          >
            {t("live.export")}
          </button>
          {onContinueInCoach && (
            <button
              type="button"
              onClick={() => {
                // Automatic notes and questions asked mid-roast, in the order they happened.
                const thread: CoachMessage[] = [
                  ...notes.current,
                  ...panelTurns.current.map((m, i) => ({ role: m.role, content: m.text, at: panelStamps.current[i] ?? Date.now() })),
                ].sort((a, b) => a.at - b.at);
                onContinueInCoach(
                  [
                    liveAttachment(
                      buildLiveContext({ profileName, plan, curve, stage: "done", elapsedS: summary.stopS, events: events.current }),
                      t("coach.label.live"),
                    ),
                  ],
                  thread,
                );
              }}
              className="min-h-11 w-full rounded-xl bg-card2 px-4 text-[14px] font-semibold text-white"
            >
              {t("coach.continueLive")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSummary(null);
              setStage("idle");
            }}
            className="min-h-11 w-full rounded-xl text-[14px] text-muted"
          >
            {t("live.newRoast")}
          </button>
        </Card>
      )}

      {stage === "done" && summary && (
        <LiveImport
          session={summary.session}
          runStartMs={summary.runStartMs}
          plan={plan}
          onLog={(log) => {
            if (summary.libraryId)
              onRecordRef.current(summary.libraryId, {
                ...summary.record,
                logName: log.fileName,
                logFcS: log.firstCrack ?? undefined,
              });
          }}
          onCompare={(log) => onCompare(profile, log)}
        />
      )}

      <p className="px-1 text-[12px] text-muted">{t("live.privacy")}</p>
      <p className="px-1 text-[12px] text-muted">{t("live.tip")}</p>

      {/* During a roast the corner coach button is hidden (one stray tap is costly), so Live offers its own; before
          and after, the corner button is the one way in. */}
      {aiConfigured && stage !== "idle" && stage !== "done" && (
        <div>
          <button
            type="button"
            onClick={() => {
              setAiMounted(true);
              setAiOpen(true);
            }}
            className="min-h-11 w-full rounded-xl bg-card2 px-4 text-[14px] font-semibold text-white"
          >
            {t("coach.open")}
          </button>
        </div>
      )}
      {aiMounted && (
        <Suspense fallback={null}>
          <AiPanel
            open={aiOpen}
            onClose={() => setAiOpen(false)}
            getContext={() => liveContext()}
            hasContext
            onTurns={(turns) => {
              panelTurns.current = turns;
              if (turns.length < panelStamps.current.length) panelStamps.current = panelStamps.current.slice(0, turns.length);
              while (panelStamps.current.length < turns.length) panelStamps.current.push(Date.now());
            }}
          />
        </Suspense>
      )}

      {alertAt != null && (
        <div
          role="alertdialog"
          aria-label={t("live.alertTitle")}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-orange p-6 text-black motion-safe:animate-pulse"
        >
          <div className="text-[44px] font-extrabold leading-tight">{t("live.alertTitle")}</div>
          <div className="text-[20px] font-semibold tabular-nums">
            {charged ? formatClock(roastS) : formatClock(alertAt)}
          </div>
          <div className="grid w-full max-w-sm gap-3">
            <button
              type="button"
              onClick={() => mark("alert")}
              className="min-h-16 rounded-2xl bg-black px-4 text-[22px] font-bold text-white"
            >
              {t("live.alertMark")}
            </button>
            <button
              type="button"
              onClick={notCrack}
              className="min-h-14 rounded-2xl bg-black/20 px-4 text-[18px] font-semibold"
            >
              {t("live.alertNo")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MicStrip({
  on,
  offText,
  state,
  level,
  pops,
  tNow,
  clockOffset,
}: {
  on: boolean;
  offText: string;
  state: DetectorState | null;
  level: number;
  pops: number[];
  tNow: number;
  /** Session seconds at Charge: arm times are shown on the roast clock once charged. */
  clockOffset: number;
}) {
  const { t } = useI18n();
  if (!on) {
    return (
      <Card className="px-4 py-3 text-[13px] text-muted">
        {t("live.mic")} · {offText}
      </Card>
    );
  }
  const base = state?.baseline ?? null;
  // Meter scale: baseline sits at 25%, full scale is 4x baseline.
  const scale = base ? base * 4 : 0.05;
  const lv = Math.min(1, level / scale);
  const bl = base ? 0.25 : 0;
  const status = !state
    ? t("live.statusWarm")
    : state.stopped
      ? t("live.statusStopped")
      : state.armAt == null
      ? t("live.statusAlways", { b: base ? base.toExponential(1) : "—" })
      : state.armed
        ? t("live.statusArmed", { t: formatClock(Math.max(0, state.armAt - clockOffset)), b: base ? base.toExponential(1) : "—" })
        : t("live.statusWaiting", { t: formatClock(Math.max(0, state.armAt - clockOffset)) });
  return (
    <Card className="space-y-2 px-4 py-3">
      <div className="text-[12px] text-muted">{t("live.mic")} · {status}</div>
      <div className="relative h-3 overflow-hidden rounded-full bg-card2" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={lv} aria-label={t("live.micLevel")}>
        <div className="h-full rounded-full bg-green" style={{ width: `${lv * 100}%` }} />
        {bl > 0 && <div className="absolute inset-y-0 w-0.5 bg-white/70" style={{ left: `${bl * 100}%` }} />}
      </div>
      <svg viewBox="0 0 600 24" className="h-6 w-full" role="img" aria-label={t("live.pops60")}>
        <rect x="0" y="0" width="600" height="24" rx="4" fill="#2c2c2e" />
        {pops.map((p) => (
          <rect key={p} x={600 - (tNow - p) * 10} y="3" width="2" height="18" fill="#ff9f0a" />
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-muted">
        <span>−60 s</span>
        <span>{t("live.pops60")}</span>
        <span>{t("live.now")}</span>
      </div>
    </Card>
  );
}

function PlanChart({
  curve,
  plan,
  nowS,
  markS,
}: {
  curve: { t: number; v: number }[];
  plan: ReturnType<typeof planFromProfile>;
  nowS: number | null;
  markS: number | null;
}) {
  const { t } = useI18n();
  const W = 600;
  const H = 160;
  const tMax = Math.max(plan.endS ?? 0, curve[curve.length - 1].t, nowS ?? 0);
  const vMin = Math.min(...curve.map((p) => p.v));
  const vMax = Math.max(...curve.map((p) => p.v));
  const x = (s: number) => (s / tMax) * W;
  const y = (v: number) => H - 6 - ((v - vMin) / Math.max(1, vMax - vMin)) * (H - 12);
  const d = curve.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");
  return (
    <Card className="px-4 py-3">
      <div className="mb-1 text-[12px] text-muted">{t("live.planNote")}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("live.plan")}>
        <path d={d} fill="none" stroke={chartTheme().bean} strokeWidth="2.5" />
        {plan.fcS != null && (
          <line x1={x(plan.fcS)} x2={x(plan.fcS)} y1="0" y2={H} stroke={chartTheme().label} strokeDasharray="4 4" />
        )}
        {markS != null && <line x1={x(markS)} x2={x(markS)} y1="0" y2={H} stroke={chartTheme().label} strokeWidth="2" />}
        {nowS != null && <line x1={x(Math.min(nowS, tMax))} x2={x(Math.min(nowS, tMax))} y1="0" y2={H} stroke="#fff" strokeWidth="2" />}
      </svg>
    </Card>
  );
}

/** Planned CC / FC / end on one bar, with your marks and the clock. */
function Timeline({
  plan,
  nowS,
  ccS,
  fcS,
}: {
  plan: RoastPlan;
  nowS: number | null;
  ccS: number | null;
  fcS: number | null;
}) {
  const { t } = useI18n();
  const tMax = Math.max(plan.endS ?? 0, plan.fcS ?? 0, nowS ?? 0, 60);
  const pos = (s: number) => `${Math.min(100, (s / tMax) * 100)}%`;
  const planned: [MessageKey, number | null, string][] = [
    ["live.tl.cc", plan.yellowS, "bg-yellow-400"],
    ["live.tl.fc", plan.fcS, "bg-orange"],
    ["live.tl.end", plan.endS, "bg-red"],
  ];
  const actual: [MessageKey, number | null][] = [
    ["live.tl.cc", ccS],
    ["live.tl.fc", fcS],
  ];
  return (
    <Card className="space-y-2 px-4 py-3">
      <div className="text-[12px] text-muted">{t("live.tl.title")}</div>
      <div className="relative h-3 rounded-full bg-card2" role="img" aria-label={t("live.tl.title")}>
        {nowS != null && <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: pos(nowS) }} />}
        {planned.map(([k, s, c]) =>
          s != null ? <div key={k} className={`absolute -top-1 h-5 w-1 rounded ${c}`} style={{ left: pos(s) }} title={t(k)} /> : null,
        )}
        {actual.map(([k, s]) =>
          s != null ? (
            <div key={k} className="absolute -bottom-1 h-3 w-1 rounded bg-green" style={{ left: pos(s) }} title={t(k)} />
          ) : null,
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-[12px]">
        {planned.map(([k, s]) => (
          <div key={k}>
            <dt className="text-muted">{t(k)}</dt>
            <dd className="font-semibold tabular-nums">
              {s != null ? formatClock(s) : "—"}
              {k === "live.tl.cc" && ccS != null && <span className="text-green"> · {formatClock(ccS)}</span>}
              {k === "live.tl.fc" && fcS != null && <span className="text-green"> · {formatClock(fcS)}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
