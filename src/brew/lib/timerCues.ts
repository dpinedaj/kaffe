import { INSTANT_KINDS, type BrewStep } from "./brewCatalogue";

/** The moments the timer speaks / vibrates / announces: once per step change, once per pour-to-wait change, once at the end. */
export type TimerCue = { type: "step"; step: BrewStep } | { type: "wait" } | { type: "done" };

type Say = (key: "cue.pour" | "cue.wait" | "cue.done", vars?: Record<string, string | number>) => string;

/** Text for a cue: "Pour to 150 grams", a plain step title, "Wait" or "Done". Pure; shared by voice and screen-reader announcements. */
export function cueText(cue: TimerCue, say: Say): string {
  if (cue.type === "wait") return say("cue.wait");
  if (cue.type === "done") return say("cue.done");
  const { step } = cue;
  if ((step.kind === "pour" || step.kind === "bloom") && step.toG != null) return say("cue.pour", { g: step.toG });
  return step.title;
}

/** Vibration pattern per cue, so haptics and voice fire on the same events. */
export function cueHaptic(cue: TimerCue): number | number[] {
  if (cue.type === "done") return [120, 80, 120];
  if (cue.type === "wait") return 60;
  return cue.step.kind && INSTANT_KINDS.includes(cue.step.kind) ? 80 : 120;
}

export interface VoiceLike {
  lang: string;
  name?: string;
  voiceURI?: string;
  localService?: boolean;
}

/** Preferred speech language tag for the app language: en-US, es-419 (Latin American Spanish). */
export function speechLang(locale: "en" | "es"): string {
  return locale === "es" ? "es-419" : "en-US";
}

/** macOS novelty / joke voices: they carry es-MX or en-US tags but are unusable for cues. */
const NOVELTY = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy)\b/i;
const QUALITY = /premium|enhanced|natural|neural|siri|google/i;
/** Latin American regions in preference order (es-419 first, Spain last). */
const LATAM = ["419", "mx", "us", "co", "ar", "cl", "pe", "ve", "ec", "gt", "cr", "uy", "pa", "do", "bo", "py", "sv", "hn", "ni", "pr", "cu"];

const normLang = (v: VoiceLike) => v.lang.replace("_", "-").toLowerCase();
const baseName = (v: VoiceLike) => (v.name ?? "").trim();

/** True for a Spanish voice from the Americas (es-419, es-MX, es-US, ...). */
export function isLatinAmerican(v: VoiceLike): boolean {
  const region = normLang(v).split("-")[1];
  return normLang(v).startsWith("es") && region !== undefined && LATAM.includes(region);
}

function tier(locale: "en" | "es", v: VoiceLike): number {
  const l = normLang(v);
  if (locale === "en") return l === "en-us" ? 0 : 1;
  const region = l.split("-")[1];
  const i = region ? LATAM.indexOf(region) : -1;
  if (i >= 0) return i;
  return l === "es-es" ? LATAM.length + 1 : LATAM.length;
}

/** Usable voices for the app language, best first: region tier, then quality names, then installed order. Novelty voices are dropped. */
export function rankVoices<V extends VoiceLike>(locale: "en" | "es", voices: readonly V[]): V[] {
  return voices
    .map((v, order) => ({ v, order }))
    .filter(({ v }) => normLang(v).startsWith(locale) && !NOVELTY.test(baseName(v)))
    .sort((a, b) => {
      const t = tier(locale, a.v) - tier(locale, b.v);
      if (t) return t;
      const q = Number(QUALITY.test(baseName(b.v))) - Number(QUALITY.test(baseName(a.v)));
      return q || a.order - b.order;
    })
    .map(({ v }) => v);
}

/** The saved voice when still installed, else the best ranked voice. */
export function pickVoice<V extends VoiceLike>(locale: "en" | "es", voices: readonly V[], preferredURI?: string): V | undefined {
  const ranked = rankVoices(locale, voices);
  if (preferredURI) {
    const saved = ranked.find((v) => (v.voiceURI ?? v.name) === preferredURI);
    if (saved) return saved;
  }
  return ranked[0];
}

const VOICE_PREF_KEY = "kaffe.voice.v1";
export type VoicePrefs = { en?: string; es?: string };

export function loadVoicePrefs(): VoicePrefs {
  try {
    if (typeof localStorage === "undefined") return {};
    const o = JSON.parse(localStorage.getItem(VOICE_PREF_KEY) ?? "{}") as Record<string, unknown>;
    return {
      en: typeof o.en === "string" ? o.en : undefined,
      es: typeof o.es === "string" ? o.es : undefined,
    };
  } catch {
    return {};
  }
}

/** Save (or with undefined, clear) the chosen voice for one app language. */
export function saveVoicePref(locale: "en" | "es", uri: string | undefined): void {
  try {
    if (typeof localStorage === "undefined") return;
    const next = { ...loadVoicePrefs(), [locale]: uri };
    localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

function synthOf(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let ready: Promise<SpeechSynthesisVoice[]> | null = null;

/** Installed voices. Chrome fills the list asynchronously, so wait for `voiceschanged` (or ~1.5 s) when it is empty. */
export function voicesReady(): Promise<SpeechSynthesisVoice[]> {
  const synth = synthOf();
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) {
    cachedVoices = now;
    return Promise.resolve(now);
  }
  ready ??= new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const finish = () => {
      synth.removeEventListener?.("voiceschanged", finish);
      cachedVoices = synth.getVoices();
      ready = null;
      resolve(cachedVoices);
    };
    synth.addEventListener?.("voiceschanged", finish);
    setTimeout(finish, 1500);
  });
  return ready;
}

/** Cached voice list (refreshed from the browser when it has any). */
function currentVoices(): SpeechSynthesisVoice[] {
  const synth = synthOf();
  const now = synth?.getVoices() ?? [];
  if (now.length) cachedVoices = now;
  return cachedVoices;
}

/** Speak one cue. No-op when the browser has no speech synthesis. Replaces anything still being spoken. */
export function speak(text: string, locale: "en" | "es"): void {
  if (!synthOf() || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(locale);
    const voice = pickVoice(locale, currentVoices(), loadVoicePrefs()[locale]);
    if (voice) {
      u.voice = voice as unknown as SpeechSynthesisVoice;
      u.lang = voice.lang;
    }
    synth.cancel();
    synth.speak(u);
  } catch {
    /* speech is a nicety; never break the timer */
  }
}

export function cancelSpeech(): void {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}
