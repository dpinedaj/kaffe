import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n/LocaleContext";
import { BREW_METHODS, INSTANT_KINDS, stepMotion, type BrewMethod, type BrewStep } from "../lib/brewCatalogue";
import { buildTimeline, formatTimer, rewind, stepIndexAt, stepPhase, tapSeconds } from "../lib/brewTimer";
import { TechniqueMotion } from "./TechniqueMotion";
import { GlossText } from "./GlossText";
import { firstMentions } from "../lib/glossary";
import { useScreenAwake } from "../hooks/useScreenAwake";
import { PourScale, PrepWeigh, ScaleButton, ScaleTareStrip, WaitScale } from "./ScalePanels";
import { scaleConnected, useScale } from "../hooks/useScale";
import { loadScaleAutoStart } from "../lib/scale/prefs";
import { autoStartStep, detectFirstPour, pourCoach, retarget, type Retarget } from "../lib/scale/pourCoach";
import { doseRescale, rescaleSteps } from "../lib/scale/doseRescale";
import { retargetDetail } from "../lib/scale/detailGrams";
import { actualFromTrace, hasDrawdown, type TraceSample } from "../lib/scale/drawdown";
import type { JournalActual } from "../lib/journal";
import { formatRate, isSlowPour, pourRate } from "../lib/pourRate";
import { cancelSpeech, cueHaptic, primeSpeech, cueText, isIos, isLatinAmerican, loadVoicePrefs, loadAddedVoices, pickerVoices, rankVoices, saveAddedVoices, suggestedVoices, saveVoicePref, speak, voicesReady, type TimerCue } from "../lib/timerCues";
import { Sheet } from "../../shared/components/Sheet";
import { Info } from "../../shared/components/Info";
import type { AfterTab } from "../lib/afterBrew";
import { smoothBehavior } from "../../shared/lib/motion";
import { Short } from "../../shared/components/Short";
import { luciReact } from "../../shared/lib/luci";

const SOUND_KEY = "kaffe.timer.sound";
/** Seconds before a step change when the timer turns red and counts down. */
const WARN_S = 10;

function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

const VOICE_KEY = "kaffe.timer.voice";
const LARGE_KEY = "kaffe.timer.large";

/** Split a paragraph into sentences ("96 °C." and "1:30." are ends; "e.g." is rare in step copy). */
function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/u).map((x) => x.trim()).filter(Boolean);
}
const CONTRAST_KEY = "kaffe.timer.contrast";

function loadFlag(key: string): boolean | null {
  try {
    const v = localStorage.getItem(key);
    return v === "on" ? true : v === "off" ? false : null;
  } catch {
    return null;
  }
}

function saveFlag(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {
    /* private mode */
  }
}

/** High contrast follows the OS setting (prefers-contrast: more) until the user flips the manual toggle. */
function loadContrast(): boolean {
  const stored = loadFlag(CONTRAST_KEY);
  if (stored != null) return stored;
  try {
    return window.matchMedia?.("(prefers-contrast: more)").matches ?? false;
  } catch {
    return false;
  }
}

function chime(ctx: AudioContext | null, times = 1, freq = 880) {
  if (!ctx) return;
  for (let i = 0; i < times; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + i * 0.22;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  }
}

export function BrewTimer({
  method,
  title,
  subtitle,
  about,
  steps,
  totalS,
  doseG,
  waterG,
  onClose,
  onDone,
}: {
  method: BrewMethod;
  title: string;
  subtitle: string;
  about?: string;
  steps: BrewStep[];
  totalS: number;
  /** Coffee dose, shown as "Weigh {dose} g" in Prep when a scale is connected. */
  doseG?: number;
  /** Total water (with any bypass), to show the ratio kept when the weighed dose rescales the pours. */
  waterG?: number;
  onClose: () => void;
  /** `actual`: what the scale measured, only with a scale connected. */
  onDone: (actual?: JournalActual, tab?: AfterTab) => void;
}) {
  const { t, locale } = useI18n();
  const scale = useScale();
  const scaleOn = scaleConnected(scale);
  const scaleG = scaleOn ? (scale.reading?.grams ?? null) : null;
  const family = BREW_METHODS.find((m) => m.id === method)?.family ?? "pour";
  /** Dose weighed at prep (scale only): pour targets follow it, the ratio stays. */
  const [weighed, setWeighed] = useState<number | null>(null);
  const rescale = useMemo(
    () => (scaleOn && weighed != null && doseG != null && waterG != null ? doseRescale(doseG, waterG, weighed, family) : null),
    [scaleOn, weighed, doseG, waterG, family],
  );
  const baseSteps = useMemo(() => (rescale ? rescaleSteps(steps, rescale.factor, family) : steps), [steps, rescale, family]);
  /** Remaining pours the user chose to shift after an overshoot / undershoot (null = the planned ones). */
  const [shift, setShift] = useState<{ idx: number; steps: BrewStep[] } | null>(null);
  const liveSteps = shift?.steps ?? baseSteps;
  const timeline = useMemo(() => buildTimeline(liveSteps, totalS), [liveSteps, totalS]);
  /** Scale readings on the brew clock, for the numbers saved to the brew log. */
  const trace = useRef<TraceSample[]>([]);
  const startPerf = useRef<number | null>(null);
  /** Brew-clock seconds at the "Drawdown done" tap (pour-over / hybrid), else null. */
  const [drawTap, setDrawTap] = useState<number | null>(null);
  /** The closing step ("Finish") lands on the end of the clock: the end card shows it, so it is not drawn twice. */
  const lastTimed = timeline.timed[timeline.timed.length - 1];
  const endStep =
    lastTimed && lastTimed.s >= timeline.totalS && lastTimed.step.pourEndS == null && lastTimed.step.kind !== "pour" ? lastTimed.step : undefined;
  const lastPourEndS = useMemo(() => timeline.timed.reduce((m, item) => Math.max(m, item.step.pourEndS ?? 0), 0), [timeline]);
  /** The text of a step with its gram amounts following the live targets (rescaled dose, shifted pours). */
  const detailOf = (step: BrewStep) => retargetDetail(step.detail, steps, liveSteps, liveSteps.indexOf(step));
  // Glossary words are explained at their first mention across the recipe, in reading order.
  const gloss = useMemo(() => {
    const marks = firstMentions(
      [...timeline.prep, ...timeline.timed.map((i) => i.step), ...timeline.after].map((s) => s.detail),
      locale,
    );
    return { prep: marks.slice(0, timeline.prep.length), timed: marks.slice(timeline.prep.length, timeline.prep.length + timeline.timed.length), after: marks.slice(timeline.prep.length + timeline.timed.length) };
  }, [timeline, locale]);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [sound, setSound] = useState(loadSound);
  const [voice, setVoice] = useState(() => loadFlag(VOICE_KEY) ?? false);
  const [large, setLarge] = useState(() => loadFlag(LARGE_KEY) ?? false);
  const [contrast, setContrast] = useState(loadContrast);
  /** Latest cue text for the screen-reader live region (independent of the voice toggle). */
  const [announce, setAnnounce] = useState("");
  const startedAt = useRef<number | null>(null);
  const banked = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const lastIdx = useRef(-1);
  const lastPhase = useRef<string>("");
  const cards = useRef<Record<string, HTMLLIElement | null>>({});
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  /** Recipe notes: shown before brewing, tucked away once you start or scroll the steps. */
  const [aboutOpen, setAboutOpen] = useState(false);
  /** Once the user taps the notes toggle, stop hiding them on scroll / start. */
  const aboutPinned = useRef(false);
  const done = elapsed >= timeline.totalS && timeline.totalS > 0;
  useScreenAwake(running, timeline.totalS);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (startedAt.current == null) return;
      setElapsed(banked.current + (performance.now() - startedAt.current) / 1000);
    }, 200);
    return () => window.clearInterval(id);
  }, [running]);

  const idx = stepIndexAt(timeline, elapsed);
  const curTimed = idx >= 0 ? timeline.timed[idx] : undefined;
  // Pour -> wait inside one step is a cue of its own; the value only changes once per step, not per frame.
  const curPhase = curTimed ? stepPhase(curTimed.step, timeline.timed[idx + 1]?.s ?? timeline.totalS, elapsed).phase : "";
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  /** One event: voice (if on), vibration and the screen-reader announcement all fire together. */
  function fireCue(cue: TimerCue) {
    const text = cueText(cue, (key, vars) => t(key, vars));
    setAnnounce(text);
    navigator.vibrate?.(cueHaptic(cue));
    if (voiceRef.current) speak(text, locale);
  }
  const fireCueRef = useRef(fireCue);
  fireCueRef.current = fireCue;

  useEffect(() => {
    if (!running) return;
    if (idx !== lastIdx.current && idx >= 0) {
      if (lastIdx.current !== -2 && sound) chime(audio.current);
      fireCueRef.current({ type: "step", step: timeline.timed[idx].step });
    } else if (idx >= 0 && idx === lastIdx.current && lastPhase.current === "pour" && curPhase === "wait") {
      fireCueRef.current({ type: "wait" });
    }
    lastIdx.current = idx;
    lastPhase.current = curPhase;
  }, [idx, curPhase, running, sound, timeline]);

  useEffect(() => {
    if (!running) return;
    setToggled({});
    const key = idx >= 0 ? `t${idx}` : "prep";
    cards.current[key]?.scrollIntoView({ behavior: smoothBehavior(), block: "center" });
  }, [idx, running]);

  useEffect(() => {
    if (done) cards.current.after?.scrollIntoView({ behavior: smoothBehavior(), block: "center" });
  }, [done]);

  useEffect(() => {
    if (!done || !running) return;
    setRunning(false);
    banked.current = timeline.totalS;
    startedAt.current = null;
    if (sound) chime(audio.current, 2);
    fireCueRef.current({ type: "done" });
    luciReact("happy");
  }, [done, running, sound, timeline.totalS]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    // iOS Safari speaks only after speech started inside a tap: the first tap or key anywhere in the timer unlocks the cues.
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchend", primeSpeech, true);
    window.addEventListener("click", primeSpeech, true);
    window.addEventListener("keydown", primeSpeech, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchend", primeSpeech, true);
      window.removeEventListener("click", primeSpeech, true);
      window.removeEventListener("keydown", primeSpeech, true);
    };
  }, [onClose]);

  // Only when the timer really closes: `onClose` is new on every render of the page, and a closed AudioContext stays silent.
  // Only cancel speech if the timer was actually started (audio.current exists). This avoids cancelling on
  // StrictMode's simulated unmount in dev, and only cleans up when the timer truly closes after being used.
  useEffect(
    () => () => {
      if (audio.current) {
        void audio.current.close().catch(() => {});
        audio.current = null;
        cancelSpeech();
      }
    },
    [],
  );

  function start() {
    primeSpeech();
    if (!audio.current) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      audio.current = Ctx ? new Ctx() : null;
    }
    void audio.current?.resume();
    if (done) reset();
    startedAt.current = performance.now();
    startPerf.current = startedAt.current - banked.current * 1000;
    setRunning(true);
    // Brewing: fold the options and notes away so the steps and the clock have the screen.
    aboutPinned.current = false;
    setAboutOpen(false);
  }

  // "Start timer on first pour": arm once the scale reads ~empty (after a tare), fire when water lands.
  const autoStart = useRef(loadScaleAutoStart());
  const armed = useRef(false);
  const prevScaleG = useRef<number | null>(null);
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (scaleG == null) return;
    const prev = prevScaleG.current;
    prevScaleG.current = scaleG;
    if (!autoStart.current || running || elapsed !== 0) return;
    const ev = autoStartStep(prev, scaleG, armed.current);
    if (ev === "arm") armed.current = true;
    else if (ev === "disarm") armed.current = false;
    else if (ev === "start" && detectFirstPour(scaleG, true, true)) {
      armed.current = false;
      startRef.current();
    }
  }, [scaleG, running, elapsed]);

  // Every reading from the first start on (also after the clock ends, the drawdown goes on) joins the trace.
  useEffect(() => {
    const r = scale.reading;
    // Paused: the clock is stopped, so these readings have no place on it (resume re-bases the clock).
    if (!scaleOn || !r || startPerf.current == null || trace.current.length > 20000 || (!running && !done)) return;
    trace.current.push({ tS: (r.at - startPerf.current) / 1000, g: r.grams });
  }, [scaleOn, scale.reading]);

  function finish(tab: AfterTab) {
    const dose = weighed ?? doseG;
    const samples = trace.current.slice().sort((a, b) => a.tS - b.tS);
    onDone(dose != null && samples.length ? actualFromTrace(samples, { doseG: dose, family, lastPourEndS, elapsedS: elapsed, tappedS: drawTap }) : undefined, tab);
  }

  function markDrawdown() {
    if (startPerf.current == null) return;
    setDrawTap(tapSeconds(performance.now(), startPerf.current, running || done ? null : banked.current));
  }

  function pause() {
    banked.current = elapsed;
    startedAt.current = null;
    setRunning(false);
  }

  function reset() {
    banked.current = 0;
    trace.current = [];
    startedAt.current = running ? performance.now() : null;
    startPerf.current = startedAt.current;
    setShift(null);
    setDrawTap(null);
    lastIdx.current = -1;
    lastPhase.current = "";
    setAnnounce("");
    setToggled({});
    setElapsed(0);
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      /* private mode */
    }
  }

  function flip(on: boolean, set: (v: boolean) => void, key: string) {
    set(!on);
    saveFlag(key, !on);
  }

  const next = timeline.timed[idx + 1];
  const untilNext = next ? next.s - elapsed : null;
  const progress = timeline.totalS > 0 ? Math.min(1, elapsed / timeline.totalS) : 0;
  const notStarted = elapsed === 0 && !running;
  const untilChange = untilNext ?? timeline.totalS - elapsed;
  const warnLeft = !done && running && untilChange > 0 && untilChange <= WARN_S ? Math.ceil(untilChange) : null;
  const currentKey = done ? "after" : notStarted ? "prep" : idx >= 0 ? `t${idx}` : "prep";
  /** During the heads-up countdown the next card opens too, so you can read what is coming. */
  const upcomingKey = warnLeft == null ? null : next ? `t${idx + 1}` : "after";

  const allKeys = [...(timeline.prep.length ? ["prep"] : []), ...timeline.timed.flatMap((item, i) => (item.step === endStep ? [] : [`t${i}`])), "after"];
  const allOpen = allKeys.every((k) => isOpen(k));

  function isOpen(key: string) {
    return toggled[key] ?? (key === currentKey || key === upcomingKey);
  }

  function setAll(open: boolean) {
    setToggled(Object.fromEntries(allKeys.map((k) => [k, open])));
  }

  function toggle(key: string) {
    setToggled((cur) => ({ ...cur, [key]: !isOpen(key) }));
  }

  function jumpTo(seconds: number) {
    if (seconds < elapsed) {
      const kept = rewind(trace.current, drawTap, seconds);
      trace.current = kept.trace;
      setDrawTap(kept.tapS);
    }
    const now = performance.now();
    banked.current = seconds;
    startedAt.current = running ? now : null;
    // The tap and the scale readings count from here too.
    if (startPerf.current != null) startPerf.current = now - seconds * 1000;
    lastIdx.current = stepIndexAt(timeline, seconds);
    lastPhase.current = "";
    setToggled({});
    setElapsed(seconds);
  }

  useEffect(() => {
    if (warnLeft == null || warnLeft > 3) return;
    if (sound) chime(audio.current, 1, 660);
    navigator.vibrate?.(40);
  }, [warnLeft, sound]);

  useEffect(() => {
    if (upcomingKey) cards.current[upcomingKey]?.scrollIntoView({ behavior: smoothBehavior(), block: "nearest" });
  }, [upcomingKey]);

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-ink text-left"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-contrast={contrast ? "high" : undefined}
    >
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="timer-announce">
        {announce}
      </div>
      <div className="border-b border-line px-3 pt-[calc(env(safe-area-inset-top)+8px)] pb-2">
        <div className="mx-auto flex w-full max-w-md items-center gap-2">
          <IconButton label={t("common.close")} onClick={onClose}>
            <path d="M6 6l12 12M18 6L6 18" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold leading-tight text-fg">{title}</h3>
            <p className="truncate text-[12px] leading-tight text-muted">{subtitle}</p>
          </div>
          <ScaleButton variant="icon" />
          <IconButton label={sound ? t("timer.soundOn") : t("timer.soundOff")} active={sound} pressed={sound} onClick={toggleSound}>
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            {sound ? <path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
          </IconButton>
          <IconButton
            label={aboutOpen ? t("timer.panelHide") : t("timer.panelShow")}
            active={aboutOpen}
            expanded={aboutOpen}
            onClick={() => {
              aboutPinned.current = true;
              setAboutOpen((v) => !v);
            }}
          >
            {aboutOpen ? <path d="M6 15l6-6 6 6" /> : <path d="M6 9l6 6 6-6" />}
          </IconButton>
        </div>
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            aboutOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
          aria-hidden={!aboutOpen}
          inert={!aboutOpen}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="mx-auto mt-1.5 flex w-full max-w-md flex-wrap gap-1.5" role="group" aria-label={t("timer.options")}>
              <OptionPill label={t("timer.voice")} on={voice} onClick={() => { if (voice) cancelSpeech(); flip(voice, setVoice, VOICE_KEY); }} />
              <OptionPill label={t("timer.large")} on={large} onClick={() => flip(large, setLarge, LARGE_KEY)} />
              <OptionPill label={t("timer.contrast")} on={contrast} onClick={() => flip(contrast, setContrast, CONTRAST_KEY)} />
            </div>
            {voice && <VoicePicker />}
            {about && <p className="mx-auto w-full max-w-md px-1 pt-2 text-[12px] leading-snug text-label">{about}</p>}
          </div>
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-3"
        onScroll={(e) => {
          if (aboutOpen && !aboutPinned.current && e.currentTarget.scrollTop > 24) setAboutOpen(false);
        }}
      >
        <div className="mx-auto flex w-full max-w-md justify-end pb-1.5">
          <button type="button" className="py-1 text-[12px] font-semibold text-accent-ink" onClick={() => setAll(!allOpen)}>
            {allOpen ? t("timer.collapseAll") : t("timer.expandAll")}
          </button>
        </div>
        <ol className="mx-auto w-full max-w-md space-y-2" aria-label={t("timer.steps")}>
          {timeline.prep.length > 0 && (
            <StepCard
              refFn={(el) => (cards.current.prep = el)}
              state={notStarted ? "now" : "done"}
              open={isOpen("prep")}
              onToggle={() => toggle("prep")}
              at={timeline.prep[0].at}
              title={timeline.prep.map((p) => p.title).join(" · ")}
            >
              {doseG != null && (
                <PrepWeigh
                  doseG={doseG}
                  rescale={rescale}
                  locked={!notStarted}
                  onUse={(g) => {
                    setWeighed(g);
                    setShift(null);
                  }}
                  onUndo={() => {
                    setWeighed(null);
                    setShift(null);
                  }}
                />
              )}
              {timeline.prep.map((p, pi) => (
                <div key={p.title} className="mt-2 first:mt-0">
                  {timeline.prep.length > 1 && <div className="text-[14px] font-medium text-fg">{p.title}</div>}
                  {/* Several to-dos read faster as a checklist than as one paragraph. */}
                  {sentences(p.detail).length > 2 ? (
                    <ul className="space-y-1 text-[14px] leading-snug text-label">
                      {sentences(p.detail).map((line, li) => (
                        <li key={li} className="flex gap-2">
                          <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-muted" />
                          <span><GlossText text={line} terms={gloss.prep[pi]} /></span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[14px] leading-relaxed text-label"><GlossText text={p.detail} terms={gloss.prep[pi]} /></p>
                  )}
                </div>
              ))}
            </StepCard>
          )}
          {timeline.timed.map((item, i) => {
            const key = `t${i}`;
            const state = done || i < idx ? "done" : i === idx && !notStarted ? "now" : "next";
            const startsIn = item.s - elapsed;
            const warn = warnLeft != null && i === idx + 1;
            const nextS = timeline.timed[i + 1]?.s ?? timeline.totalS;
            if (endStep && item.step === endStep) return null;
            if (item.step.kind && INSTANT_KINDS.includes(item.step.kind)) {
              return (
                <EventRow
                  key={key}
                  refFn={(el) => (cards.current[key] = el)}
                  state={state}
                  warn={warn}
                  text={t("timer.event", { at: item.step.at, title: item.step.title })}
                  why={<GlossText text={detailOf(item.step)} terms={gloss.timed[i]} />}
                  note={item.step.note ? { title: item.step.title, text: item.step.note } : undefined}
                  badge={state === "next" && !notStarted ? t("timer.in", { t: formatTimer(startsIn) }) : undefined}
                />
              );
            }
            const phase = state === "now" ? stepPhase(item.step, nextS, elapsed) : null;
            return (
              <StepCard
                key={key}
                large={large}
                refFn={(el) => (cards.current[key] = el)}
                state={state}
                warn={warn}
                open={isOpen(key)}
                onToggle={() => toggle(key)}
                at={item.step.at}
                title={item.step.title}
                badge={
                  state === "now" && untilNext != null
                    ? t("timer.left", { t: formatTimer(untilNext) })
                    : state === "next" && !notStarted
                      ? t("timer.in", { t: formatTimer(startsIn) })
                      : undefined
                }
              >
                {phase && phase.phase !== "other" && phase.phase !== "instant" && (
                  <PhaseBlock
                    phase={phase}
                    step={item.step}
                    startS={item.s}
                    elapsed={elapsed}
                    scaleG={scaleG}
                    flowGps={scale.flowGps}
                    family={family}
                    large={large}
                    retarget={phase.phase === "wait" && scaleG != null ? retarget(liveSteps, liveSteps.indexOf(item.step), scaleG) : undefined}
                    onDrawdown={hasDrawdown(family) && item.step.pourEndS != null && item.step.pourEndS >= lastPourEndS ? markDrawdown : undefined}
                    drawdownAt={drawTap}
                    shifted={shift?.idx === liveSteps.indexOf(item.step)}
                    onShift={(r) => setShift({ idx: liveSteps.indexOf(item.step), steps: r.steps })}
                  />
                )}
                <p className={`${large && state === "now" ? "text-[19px]" : "text-[15px]"} leading-relaxed text-label`}>
                  <GlossText text={detailOf(item.step)} terms={gloss.timed[i]} />
                  {item.step.note && <> <Info title={item.step.title}>{item.step.note}</Info></>}
                </p>
                {(state === "now" || warn) && (() => { const m = stepMotion(item.step, method); return m && <TechniqueMotion motion={m} method={method} />; })()}
                {state !== "now" && !warn && (
                  <button
                    type="button"
                    className="mt-2 text-[13px] font-semibold text-accent-ink"
                    onClick={(e) => {
                      e.stopPropagation();
                      jumpTo(item.s);
                    }}
                  >
                    {t("timer.jump")}
                  </button>
                )}
              </StepCard>
            );
          })}
          <StepCard
            refFn={(el) => {
              cards.current.after = el;
              if (endStep) cards.current[`t${timeline.timed.length - 1}`] = el;
            }}
            state={done ? "now" : "next"}
            warn={warnLeft != null && !next}
            open={isOpen("after")}
            onToggle={() => toggle("after")}
            at={formatTimer(timeline.totalS)}
            title={endStep ? endStep.title : t("timer.done")}
            badge={!done && !notStarted ? t("timer.in", { t: formatTimer(timeline.totalS - elapsed) }) : undefined}
          >
            {endStep && (
              <p className="mb-2 text-[15px] leading-relaxed text-label">
                <GlossText text={detailOf(endStep)} terms={gloss.timed[timeline.timed.length - 1]} />
                {endStep.note && <> <Info title={endStep.title}>{endStep.note}</Info></>}
              </p>
            )}
            {timeline.after.map((p, ai) => (
              <div key={p.title} className="mb-2">
                <div className="text-[14px] font-medium text-fg">{p.title}</div>
                <p className="text-[14px] leading-relaxed text-label"><GlossText text={p.detail} terms={gloss.after[ai]} /></p>
              </div>
            ))}
            {hasDrawdown(family) && (running || done) && elapsed >= lastPourEndS && (
              <DrawdownTap at={drawTap} onTap={markDrawdown} />
            )}
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(["taste", "extract"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className="rounded-xl bg-accent px-4 py-3 text-[15px] font-semibold text-on-accent"
                  onClick={(e) => {
                    e.stopPropagation();
                    finish(tab);
                  }}
                >
                  {tab === "taste" ? `★ ${t("after.rate")}` : `◎ ${t("after.measure")}`}
                </button>
              ))}
            </div>
          </StepCard>
        </ol>
      </div>

      <div className="glass glass-still border-t border-line px-4 pt-0 pb-[calc(env(safe-area-inset-bottom)+10px)]">
        <div className="mx-auto w-full max-w-md">
          <ScaleTareStrip />
          <div
            className="-mx-4 mt-2 h-1 bg-card2 sm:mx-0 sm:rounded-full"
            role="progressbar"
            aria-label={t("timer.progress")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className={`h-full transition-[width] duration-200 sm:rounded-full ${warnLeft != null ? "bg-red" : "bg-accent"}`}
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          {/* A container, so narrow phones and a narrow floating panel both drop the Start label before anything overlaps. */}
          <div className="@container">
          <div className="flex items-center gap-3 pt-2.5" data-testid="timer-footer">
            <div className="min-w-0 flex-1">
              {/* "de 2:30" stays on one line and moves under the clock when the row has no room for it. */}
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span
                  role="timer"
                  aria-label={t("timer.clock", { t: formatTimer(elapsed) })}
                  className={`${large ? "text-[64px]" : "text-[36px]"} font-semibold tabular-nums leading-none ${
                    warnLeft != null ? "animate-pulse text-red" : done ? "text-green" : "text-fg"
                  }`}
                >
                  {formatTimer(done ? timeline.totalS : elapsed)}
                </span>
                <span className={`${large ? "text-[16px]" : "text-[12px]"} whitespace-nowrap tabular-nums text-muted`}>
                  {done
                    ? elapsed - timeline.totalS >= 1
                      ? t("timer.over", { t: formatTimer(elapsed - timeline.totalS) })
                      : ""
                    : t("timer.of", { total: formatTimer(timeline.totalS) })}
                </span>
              </div>
              {!done && next && untilNext != null && (
                <div
                  className={`mt-1 truncate ${large ? "text-[16px]" : "text-[12px]"} leading-tight tabular-nums ${
                    warnLeft != null ? "font-semibold text-red" : "text-label"
                  }`}
                >
                  {t("timer.nextIn", { title: next.step.title, t: formatTimer(untilNext) })}
                </div>
              )}
            </div>
            <button
              type="button"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card2 text-fg disabled:text-muted"
              onClick={reset}
              disabled={notStarted}
              aria-label={t("timer.reset")}
              title={t("timer.reset")}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4.5 12a7.5 7.5 0 107.5-7.5H8" />
                <path d="M10 2 7.5 4.5 10 7" />
              </svg>
            </button>
            <button
              type="button"
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-warm pr-5 pl-4 text-[15px] font-semibold text-on-warm"
              onClick={running ? pause : start}
              aria-label={running ? t("timer.pause") : notStarted ? t("timer.start") : done ? t("timer.again") : t("timer.resume")}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                {running ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
              </svg>
              <span className={large ? "@max-[24rem]:hidden" : "@max-[20rem]:hidden"}>
                {running ? t("timer.pause") : notStarted ? t("timer.start") : done ? t("timer.again") : t("timer.resume")}
              </span>
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Pour window: what to pour and by when, with a live scale target; then the wait until the next step. */
function PhaseBlock({
  phase,
  step,
  startS,
  elapsed,
  scaleG,
  flowGps,
  family,
  large,
  retarget: suggestion,
  shifted,
  onShift,
  onDrawdown,
  drawdownAt,
}: {
  phase: ReturnType<typeof stepPhase>;
  step: BrewStep;
  startS: number;
  elapsed: number;
  scaleG: number | null;
  flowGps: number;
  family: Parameters<typeof pourRate>[1];
  large: boolean;
  retarget?: Retarget;
  shifted: boolean;
  onShift: (r: Retarget) => void;
  /** Set on the last pour's wait phase of pour-over / hybrid: records when the bed finished draining. */
  onDrawdown?: () => void;
  drawdownAt?: number | null;
}) {
  const { t } = useI18n();
  const rate = pourRate(step, family);
  const slow = scaleG != null && rate != null && step.toG != null && scaleG < step.toG - 1 && isSlowPour(flowGps, rate.mlPerS, elapsed - startS);
  if (phase.phase === "pour") {
    const endS = phase.pourEndS ?? startS;
    const frac = Math.min(1, Math.max(0, 1 - phase.remainingS / Math.max(1, endS - startS)));
    return (
      <div className="mb-2 rounded-xl bg-accent-soft p-3">
        <div className={`${large ? "text-[20px]" : "text-[15px]"} font-semibold text-fg`}>{t("timer.pourTo", { g: step.toG ?? 0, t: formatTimer(endS) })}</div>
        {rate && (
          <div className="mt-1 text-[13px] tabular-nums text-label" title={t("timer.rateHint")} data-testid="pour-rate">
            {t("timer.rate", { r: formatRate(rate.mlPerS), s: rate.windowS })}
            {scaleG != null && <span className="block">{t("timer.rateFlow", { f: (Math.round(flowGps * 10) / 10).toFixed(1), r: formatRate(rate.mlPerS) })}</span>}
          </div>
        )}
        {slow && rate && (
          <div className="mt-1 text-[13px] leading-snug text-orange" role="status" data-testid="slow-pour">
            {t("scale.slowPour", { f: (Math.round(flowGps * 10) / 10).toFixed(1), r: formatRate(rate.mlPerS) })}
          </div>
        )}
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card2">
          <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${frac * 100}%` }} />
        </div>
        {scaleG != null && step.toG != null ? (
          <PourScale
            grams={scaleG}
            toG={step.toG}
            coach={pourCoach({ fromG: step.fromG ?? 0, toG: step.toG, startS, pourEndS: endS, elapsedS: elapsed, grams: scaleG })}
          />
        ) : (
          <div className="mt-2 text-[14px] tabular-nums text-label">{t("timer.scale", { g: phase.expectedG ?? 0 })}</div>
        )}
      </div>
    );
  }
  return (
    <div className="mb-2 rounded-xl bg-card2/70 p-3">
      <div className={`${large ? "text-[20px]" : "text-[15px]"} font-semibold text-fg`}>{t("timer.wait")}</div>
      <div className="mt-1 text-[14px] tabular-nums text-label">{t("timer.waitLeft", { t: formatTimer(phase.remainingS) })}</div>
      {scaleG != null && step.toG != null && <WaitScale grams={scaleG} toG={step.toG} retarget={suggestion} shifted={shifted} onShift={onShift} />}
      {onDrawdown && <DrawdownTap at={drawdownAt ?? null} onTap={onDrawdown} />}
    </div>
  );
}

/** "Drawdown done": the one tap that times the drain when the scale cannot see it (brewer and server both on it). */
function DrawdownTap({ at, onTap }: { at: number | null; onTap: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mt-2">
      <button
        type="button"
        className="rounded-lg bg-card2 px-3 py-1.5 text-[13px] font-semibold text-accent-ink"
        data-testid="drawdown-done"
        onClick={(e) => {
          e.stopPropagation();
          onTap();
        }}
      >
        {at == null ? t("timer.drawdownDone") : t("timer.drawdownAt", { t: formatTimer(at) })}
      </button>
    </div>
  );
}

/** A single action (lift the dripper, open the valve, heat off): one line, not a card with a countdown. */
function EventRow({
  state,
  warn,
  text,
  why,
  note,
  badge,
  refFn,
}: {
  state: "done" | "now" | "next";
  warn?: boolean;
  text: string;
  why: React.ReactNode;
  note?: { title: string; text: string };
  badge?: string;
  refFn: (el: HTMLLIElement | null) => void;
}) {
  const tone = warn ? "ring-2 ring-red" : state === "now" ? "ring-1 ring-accent" : "";
  return (
    <li ref={refFn} className={`rounded-xl bg-card/80 px-4 py-2 ${tone} ${state === "done" ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[14px] font-semibold text-fg">⚡ {text}</span>
        {badge && <span className={`shrink-0 text-[12px] tabular-nums ${warn ? "animate-pulse font-bold text-red" : "text-muted"}`}>{badge}</span>}
      </div>
      <p className="text-[13px] leading-snug text-label">
        {why}
        {note && <> <Info title={note.title}>{note.text}</Info></>}
      </p>
    </li>
  );
}

function StepCard({
  large,
  state,
  warn,
  open,
  onToggle,
  at,
  title,
  badge,
  refFn,
  children,
}: {
  large?: boolean;
  state: "done" | "now" | "next";
  warn?: boolean;
  open: boolean;
  onToggle: () => void;
  at: string;
  title: string;
  badge?: string;
  refFn: (el: HTMLLIElement | null) => void;
  children: React.ReactNode;
}) {
  const tone = warn
    ? "bg-card ring-2 ring-red"
    : state === "now"
      ? "surface bg-card ring-1 ring-accent"
      : state === "done"
        ? "bg-card/50"
        : "bg-card/80";
  return (
    <li ref={refFn} className={`rounded-2xl ${tone}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
            state === "done" ? "bg-green/20 text-green" : state === "now" ? "bg-accent text-on-accent" : "bg-card2 text-muted"
          }`}
          aria-hidden="true"
        >
          {state === "done" ? "✓" : state === "now" ? "●" : ""}
        </span>
        <span className="w-14 shrink-0 text-[12px] font-semibold tabular-nums text-accent-ink">{at}</span>
        <span className={`min-w-0 flex-1 truncate font-medium ${state === "done" ? "text-muted" : "text-fg"} ${state === "now" ? (large ? "text-[22px]" : "text-[17px]") : "text-[15px]"}`}>
          {title}
        </span>
        {badge && (
          <span
            className={`shrink-0 tabular-nums ${
              warn ? "animate-pulse text-[15px] font-bold text-red" : "text-[12px] text-muted"
            }`}
          >
            {badge}
          </span>
        )}
        <span className={`shrink-0 text-[12px] text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true">
          ▾
        </span>
      </button>
      {open && <div className="px-4 pb-4 pl-[4.75rem]">{children}</div>}
    </li>
  );
}

function IconButton({
  label,
  onClick,
  active = true,
  pressed,
  expanded,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card2 ${active ? "text-fg" : "text-muted"}`}
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      title={label}
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/** Compact voice chooser shown while spoken cues are on: ranked voices for the app language, a Test button, and an install hint when no Latin American Spanish voice exists. */
const ADD_VOICES = "__add";

function VoicePicker() {
  const { t, locale } = useI18n();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [saved, setSaved] = useState(() => loadVoicePrefs()[locale] ?? "");
  const [added, setAdded] = useState(() => loadAddedVoices(locale));
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    let live = true;
    void voicesReady().then((v) => live && setVoices(v));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    setSaved(loadVoicePrefs()[locale] ?? "");
    setAdded(loadAddedVoices(locale));
  }, [locale]);
  const ranked = useMemo(() => rankVoices(locale, voices), [locale, voices]);
  const suggested = useMemo(() => suggestedVoices(ranked), [ranked]);
  const regions = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      return null;
    }
  }, [locale]);
  const label = (v: SpeechSynthesisVoice) => {
    const tag = v.lang.replace("_", "-");
    const region = tag.split("-")[1];
    let place = tag;
    try {
      place = (region ? regions?.of(region.toUpperCase()) : undefined) || tag;
    } catch {
      /* unknown region code */
    }
    // Apple names repeat the language: "Reed (Spanish (Mexico))" → "Reed — México"; skip the region when the name has it.
    const name = v.name.replace(/\s*\(.*\)\s*$/, "").trim() || v.name;
    return name.toLowerCase().includes(place.toLowerCase()) ? name : `${name} — ${place}`;
  };
  const id = (v: SpeechSynthesisVoice) => v.voiceURI || v.name;
  const listed = pickerVoices(ranked, added);
  // No "automatic" entry: the first suggested voice is simply the selected default until the user picks another.
  const value = listed.some((v) => id(v) === saved) ? saved : listed[0] ? id(listed[0]) : "";
  const others = ranked.filter((v) => !suggested.includes(v));
  const sample = t("cue.pour", { g: 150 });
  const ios = typeof navigator !== "undefined" && isIos(navigator);
  if (ranked.length === 0 && locale !== "es") return null;
  return (
    <div className="mx-auto mt-1.5 w-full max-w-md">
      {ranked.length > 0 && (
        <div className="flex items-center gap-1.5">
          <select
            aria-label={t("timer.voicePick")}
            className="min-w-0 flex-1 rounded-lg bg-card2 px-2 py-1 text-[12px] text-label"
            value={value}
            onChange={(e) => {
              if (e.target.value === ADD_VOICES) {
                setAdding(true);
                return;
              }
              saveVoicePref(locale, e.target.value);
              setSaved(e.target.value);
            }}
          >
            {listed.map((v) => (
              <option key={id(v)} value={id(v)}>
                {label(v)}
              </option>
            ))}
            {others.length > 0 && <option value={ADD_VOICES}>{t("timer.voiceAdd")}</option>}
          </select>
          <button
            type="button"
            className="shrink-0 rounded-full bg-card2 px-3 py-1 text-[12px] font-semibold text-label"
            onClick={() => speak(sample, locale)}
          >
            {t("timer.voiceTest")}
          </button>
        </div>
      )}
      {locale === "es" && !ranked.some(isLatinAmerican) && <div className="mt-1 text-[11px] leading-snug text-label"><Short text={t("timer.voiceHintEs")} /></div>}
      {ios && <div className="mt-1 text-[11px] leading-snug text-label"><Short text={t("timer.voiceIosSilent")} /></div>}
      {adding &&
        createPortal(
          <AddVoicesSheet
            voices={others}
            initial={added}
            label={label}
            id={id}
            onPreview={(v) => speak(sample, locale, id(v))}
            onDone={(next) => {
              saveAddedVoices(locale, next);
              setAdded(next);
              // The voice in use was removed from the list: back to the first suggested voice.
              if (saved && !suggested.some((v) => id(v) === saved) && !next.includes(saved)) {
                saveVoicePref(locale, undefined);
                setSaved("");
              }
              setAdding(false);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

/** Checklist of the other voices on this device: tick one, a few or all to add them to the picker. */
function AddVoicesSheet({
  voices,
  initial,
  label,
  id,
  onPreview,
  onDone,
}: {
  voices: SpeechSynthesisVoice[];
  initial: string[];
  label: (v: SpeechSynthesisVoice) => string;
  id: (v: SpeechSynthesisVoice) => string;
  onPreview: (v: SpeechSynthesisVoice) => void;
  onDone: (added: string[]) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(() => new Set(initial.filter((u) => voices.some((v) => id(v) === u))));
  const all = picked.size === voices.length;
  const toggle = (u: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(u)) n.delete(u);
      else n.add(u);
      return n;
    });
  const done = () => onDone(voices.map(id).filter((u) => picked.has(u)));
  return (
    // z-[90] stacks above the full-screen timer (z-[70]).
    <Sheet
      onClose={done}
      label={t("timer.voiceAddTitle")}
      z="z-[90]"
      padBottom="pb-[max(1rem,env(safe-area-inset-bottom))]"
      className="max-h-[80vh] max-w-md bg-card"
    >
      {(close) => (
        <>
        <div data-sheet-drag className="flex items-start gap-3 px-5 pt-3 pb-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-[17px] font-semibold text-fg">{t("timer.voiceAddTitle")}</h3>
            <div className="mt-0.5 text-[12px] leading-snug text-muted"><Short text={t("timer.voiceAddHelp")} /></div>
          </div>
          <button type="button" className="text-[15px] font-semibold text-accent-ink" onClick={close}>
            {t("coffees.done")}
          </button>
        </div>
        <div className="px-5 pb-1">
          <button
            type="button"
            className="text-[12px] font-semibold text-accent-ink"
            onClick={() => setPicked(all ? new Set() : new Set(voices.map(id)))}
          >
            {all ? t("timer.voiceNone") : t("timer.voiceAll")}
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-3">
          {voices.map((v) => (
            <li key={id(v)} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
              <label className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-[14px] text-fg">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-accent" checked={picked.has(id(v))} onChange={() => toggle(id(v))} />
                <span className="truncate">{label(v)}</span>
              </label>
              <button
                type="button"
                className="shrink-0 rounded-full bg-card2 px-2.5 py-1 text-[12px] font-semibold text-label"
                aria-label={`${t("timer.voiceTest")}: ${v.name}`}
                onClick={() => onPreview(v)}
              >
                ▶
              </button>
            </li>
          ))}
        </ul>
        </>
      )}
    </Sheet>
  );
}

function OptionPill({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`rounded-full px-3 py-1 text-[12px] font-semibold ${on ? "bg-accent text-on-accent" : "bg-card2 text-label"}`}
      aria-pressed={on}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
