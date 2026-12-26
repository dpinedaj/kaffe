import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../../i18n/LocaleContext";
import type { MessageKey } from "../../../i18n/en";
import { createAudioListener, holdWakeLock, ListenError, vibrateAlert, type AudioListener } from "../crackListen/audio";
import { createCrackDetector, DETECTOR_VERSION, type CrackDetector, type DetectorState } from "../crackListen/detector";
import { armAtFor, developmentNow, planFromProfile, shortDevelopmentS } from "../crackListen/plan";
import { luciReact } from "../../../shared/lib/luci";
import { createTraceRecorder, saveSession, type ListenSession } from "../crackListen/session";
import { expandCurve, formatClock } from "../curve";
import { defaultIntent } from "../generate";
import { buildLiveContext, type LiveEvent, type LiveEventKind } from "../ai/coachContext";
import { isAiConfigured, resolveCoachTransport } from "../ai/coachTransport";
import { liveAttachment } from "../ai/attachments";
import type { CoachAttachment, CoachMessage } from "../../../shared/lib/ai/chatStore";
import type { OverlayCoachChatTurn } from "../ai/overlayCoach";
import { createLiveCommentary } from "../ai/liveCommentary";
import { parseCoachReply } from "../ai/overlayCoach";
import { parseKpro, type KproProfile } from "../../../shared/lib/kpro";
import type { RoastEntry, RoastRecord, RoastSource, SavedProfile } from "../../../shared/lib/storage";
import type { RoastLog } from "../klog";

const AiPanel = lazy(() => import("../../components/AiPanel").then((m) => ({ default: m.AiPanel })));

const AI_LIVE_KEY = "kaffe.ai.liveCommentary";

/** A profile handed in from Plan ("Roast this now"). */
export interface LivePreset {
  key: string;
  name: string;
  kproText: string;
  /** Library item this profile came from, so the roast can be stored with it. */
  libraryId?: string;
  /** Bean settings the profile was made with. */
  intent?: RoastEntry["intent"];
}

export type Stage = "idle" | "started" | "charged" | "marked" | "done";
export type MicState = "off" | "on" | "denied" | "nomic" | "unsupported" | "other";

export const STUDIO_ID = "__preset";
export const NONE_ID = "";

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

export interface Summary {
  markS: number | null;
  alertS: number | null;
  stopS: number;
  dtr: number | null;
  ccS: number | null;
  session: ListenSession;
  runStartMs: number;
  libraryId: string | undefined;
  record: RoastRecord;
  /** The browser refused to store the roast (storage full). */
  saveFailed: boolean;
}

export interface LiveSessionProps {
  library: SavedProfile[];
  preset: LivePreset | null;
  /** Open Review (summary: load this roast's log). */
  onOpenReview: () => void;
  /** Review with the plan (profile) and the imported log as two tracks. */
  onCompare: (plan: KproProfile | null, log: RoastLog) => void;
  /** Keep a finished roast in the Library; returns the id of its entry. Throws when it cannot be stored. */
  onStoreRoast: (record: RoastRecord, from: RoastSource) => string;
  /** Update a roast record (an imported log) on a Library entry. */
  onRecordRoast: (libraryId: string, record: RoastRecord) => void;
  /** An alert fired: bring Roast mode to the front (it may be behind another mode). */
  onAlert?: () => void;
  /** The roast just ended: a snapshot the Coach tab can attach ("Last live session"). */
  onSnapshot?: (attachment: CoachAttachment) => void;
  /** Save the live thread and a live snapshot as a Coach chat and open it. */
  onContinueInCoach?: (attachments: CoachAttachment[], messages: CoachMessage[]) => void;
  /** False while another screen is in front: the session keeps running; a bar offers a way back or out. */
  visible?: boolean;
  /** Bring Roast mode to the front (from the listening bar). */
  onShow?: () => void;
  children: ReactNode;
}

/** One level sample on the roast clock (seconds since Charge). */
export interface MicSample {
  t: number;
  v: number;
}

/**
 * The live roast run engine: moved out of the old Live page so that it outlives mode switches. It owns the run
 * (session, detector, listener, trace, pops, marks), the 250 ms tick, the wake lock and persistence. The Roast mode UI
 * only reads this state and calls its actions. The detector, session and audio logic is untouched.
 */
function useLiveEngine({
  library,
  preset,
  onOpenReview,
  onCompare,
  onRecordRoast,
  onStoreRoast,
  onAlert,
  onSnapshot,
  onContinueInCoach,
  visible = true,
  onShow,
}: Omit<LiveSessionProps, "children">) {
  const { t, locale } = useI18n();
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;
  const onSnapshotRef = useRef(onSnapshot);
  onSnapshotRef.current = onSnapshot;
  const onRecordRef = useRef(onRecordRoast);
  onRecordRef.current = onRecordRoast;
  const onStoreRef = useRef(onStoreRoast);
  onStoreRef.current = onStoreRoast;
  const [profileId, setProfileId] = useState<string>(preset ? STUDIO_ID : NONE_ID);
  const [stage, setStage] = useState<Stage>("idle");
  // The floating coach stays out of the way while a roast is being recorded.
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
  /** The profile the session started with: once started, the plan shown everywhere is this snapshot. */
  const [locked, setLocked] = useState<KproProfile | null>(null);

  // When Plan hands over a new profile, select it.
  const presetKey = preset?.key;
  useEffect(() => {
    if (presetKey && stage === "idle") setProfileId(STUDIO_ID);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKey]);

  const selected = useMemo(() => {
    if (profileId === STUDIO_ID && preset) return parse(preset.kproText, preset.name);
    const item = library.find((p) => p.id === profileId);
    return item ? parse(item.kproText, item.name) : null;
  }, [profileId, preset, library]);
  const profile = locked ?? selected;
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
    /** Mic level on the roast clock (from Charge), for the chart's Mic pane. */
    micHist: [] as MicSample[],
    /** Where the roast is filed, fixed at Start: its Library item and the profile it follows. */
    source: { entry: null } as RoastSource,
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

  // Released only when the provider unmounts (the app closes), or on abort / finish.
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

  // Save the trace the moment the page is hidden or closed (a phone may drop the tab without another chance).
  useEffect(() => {
    if (stage === "idle" || stage === "done") return;
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    const onPageHide = () => persist();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [stage, persist]);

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
      if (r.chargeMs != null && r.listener) r.micHist.push({ t: (Date.now() - r.chargeMs) / 1000, v: r.level });
      if (++n % 40 === 0) persist();
    }, 250);
    return () => clearInterval(id);
  }, [stage, persist]);

  async function start() {
    const r = run.current;
    r.trace = createTraceRecorder();
    r.pops = [];
    r.micHist = [];
    r.level = 0;
    r.chargeMs = null;
    r.ccMarkMs = null;
    r.fcMarkMs = null;
    setLocked(selected);
    const item = library.find((p) => p.id === profileId);
    const fromPreset = profileId === STUDIO_ID ? preset : null;
    r.source = {
      libraryId: fromPreset ? fromPreset.libraryId : item?.id,
      entry: !selected
        ? null
        : fromPreset
          ? { kproText: fromPreset.kproText, curveName: fromPreset.name, intent: fromPreset.intent }
          : item
            ? { kproText: item.kproText, curveName: item.curveName, intent: item.intent }
            : null,
    };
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
          luciReact("alert");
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
      profileName: (selected ?? profile)?.name,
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
      luciReact("happy");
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
    let libraryId: string | undefined;
    let saveFailed = false;
    try {
      libraryId = onStoreRef.current(record, r.source);
    } catch {
      saveFailed = true;
    }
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
      saveFailed,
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
    setLocked(null);
    setStage("idle");
  }

  function newRoast() {
    setSummary(null);
    setLocked(null);
    setStage("idle");
  }

  function continueInCoach() {
    if (!onContinueInCoach || !summary) return;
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
  }

  const r = run.current;
  const running = stage !== "idle" && stage !== "done";
  const roastS = r.chargeMs != null && stage !== "done" ? Math.max(0, (now - r.chargeMs) / 1000) : 0;
  const markS = r.fcMarkMs != null && r.chargeMs != null ? (r.fcMarkMs - r.chargeMs) / 1000 : null;
  const charged = stage === "charged" || stage === "marked";
  const ccS = r.ccMarkMs != null && r.chargeMs != null ? (r.ccMarkMs - r.chargeMs) / 1000 : null;
  // Hidden behind another screen while a roast runs: the mic is still on, so say so and offer a way back or out.
  const awayBar =
    !visible && running
      ? createPortal(
          <div
            role="status"
            className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto lg:bottom-3 flex max-w-md items-center gap-2 rounded-2xl bg-card2 px-3 py-2 text-[13px] text-fg shadow-lg ring-1 ring-line"
          >
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t("live.listeningAway")}</span>
            <button type="button" onClick={() => onShow?.()} className="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-accent-ink">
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
  const shortDev = plan ? shortDevelopmentS(plan, markS) : null;
  const dev = markS != null ? developmentNow(roastS, markS, plan?.targetDtr ?? null) : null;

  const alertDialog =
    alertAt != null ? (
      <div
        role="alertdialog"
        aria-label={t("live.alertTitle")}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-orange p-6 text-black motion-safe:animate-pulse"
      >
        <div className="text-[44px] font-extrabold leading-tight">{t("live.alertTitle")}</div>
        <div className="text-[20px] font-semibold tabular-nums">{charged ? formatClock(roastS) : formatClock(alertAt)}</div>
        <div className="grid w-full max-w-sm gap-3">
          <button
            type="button"
            onClick={() => mark("alert")}
            className="min-h-16 rounded-2xl bg-black px-4 text-[22px] font-bold text-white"
          >
            {t("live.alertMark")}
          </button>
          <button type="button" onClick={notCrack} className="min-h-14 rounded-2xl bg-black/20 px-4 text-[18px] font-semibold">
            {t("live.alertNo")}
          </button>
        </div>
      </div>
    ) : null;

  const aiPanel = aiMounted ? (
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
  ) : null;

  // Actions read the latest closure through a ref, so the functions handed out never change identity.
  const latest = useRef({
    start, charge, markCc, mark, notCrack, finish, abort, newRoast, continueInCoach, onOpenReview, onCompare,
    openCoachPanel: () => {
      setAiMounted(true);
      setAiOpen(true);
    },
    onRecordRoast: (id: string, rec: RoastRecord) => onRecordRef.current(id, rec),
  });
  latest.current = {
    start, charge, markCc, mark, notCrack, finish, abort, newRoast, continueInCoach, onOpenReview, onCompare,
    openCoachPanel: latest.current.openCoachPanel,
    onRecordRoast: latest.current.onRecordRoast,
  };
  const actions = useMemo(
    () => ({
      start: () => void latest.current.start(),
      charge: () => latest.current.charge(),
      markCc: () => latest.current.markCc(),
      mark: (source: "alert" | "manual") => latest.current.mark(source),
      notCrack: () => latest.current.notCrack(),
      finish: () => latest.current.finish(),
      abort: () => latest.current.abort(),
      newRoast: () => latest.current.newRoast(),
      openCoachPanel: () => latest.current.openCoachPanel(),
      onOpenReview: () => latest.current.onOpenReview(),
      onCompare: (p: KproProfile | null, log: RoastLog) => latest.current.onCompare(p, log),
      onRecordRoast: (id: string, rec: RoastRecord) => latest.current.onRecordRoast(id, rec),
      continueInCoach: () => latest.current.continueInCoach(),
    }),
    [],
  );
  const hasCoachHandoff = Boolean(onContinueInCoach);
  const setCommentary = useCallback((on: boolean) => {
    setCommentaryOn(on);
    try {
      localStorage.setItem(AI_LIVE_KEY, on ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Changes only on real events (stage, selection, profile), never on the 250 ms tick.
  const stable = useMemo(
    () => ({
      stage,
      running,
      charged,
      mic,
      summary,
      note,
      profileId,
      setProfileId,
      preset,
      library,
      profile,
      plan,
      curve,
      profileName,
      aiConfigured,
      commentaryOn,
      setCommentaryOn: setCommentary,
      ...actions,
      continueInCoach: hasCoachHandoff ? actions.continueInCoach : undefined,
    }),
    [stage, running, charged, mic, summary, note, profileId, preset, library, profile, plan, curve, profileName, aiConfigured, commentaryOn, setCommentary, actions, hasCoachHandoff],
  );

  const clockOffset = r.chargeMs != null ? (r.chargeMs - r.startedMs) / 1000 : 0;
  // Re-created every tick: only the small components that show the clock read it.
  const tick = {
    roastS,
    markS,
    ccS,
    dev,
    shortDev,
    phaseKey,
    det,
    level,
    popTimes,
    /** Session seconds at Charge: detector times are shown on the roast clock once charged. */
    clockOffset,
    /** Mic level on the roast clock and the pops (roast seconds), for the chart's Mic pane. */
    micHist: r.micHist,
    pops: r.pops.map((p) => p - clockOffset).filter((p) => p >= 0),
  };

  return {
    stable,
    tick,
    // overlays rendered by the provider (outside the mode UI, so they work from any mode)
    overlays: (
      <>
        {awayBar}
        {alertDialog}
        {aiPanel}
      </>
    ),
  };
}

export type LiveSession = ReturnType<typeof useLiveEngine>["stable"];
export type LiveTick = ReturnType<typeof useLiveEngine>["tick"];

const LiveSessionContext = createContext<LiveSession | null>(null);
const LiveTickContext = createContext<LiveTick | null>(null);

/** Mounted once at the app level: a roast keeps running whichever mode (or brew screen) is in front. */
export function LiveSessionProvider({ children, ...props }: LiveSessionProps) {
  const { stable, tick, overlays } = useLiveEngine(props);
  return (
    <LiveSessionContext.Provider value={stable}>
      <LiveTickContext.Provider value={tick}>
        {children}
        {overlays}
      </LiveTickContext.Provider>
    </LiveSessionContext.Provider>
  );
}

/** Stable session state and actions: does not change on the clock tick. */
export function useLiveSession(): LiveSession {
  const v = useContext(LiveSessionContext);
  if (!v) throw new Error("useLiveSession needs a LiveSessionProvider");
  return v;
}

/** The ticking values (clock, detector, mic trace): subscribe only from small components. */
export function useLiveTick(): LiveTick {
  const v = useContext(LiveTickContext);
  if (!v) throw new Error("useLiveTick needs a LiveSessionProvider");
  return v;
}
