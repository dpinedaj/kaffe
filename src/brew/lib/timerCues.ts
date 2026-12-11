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

/** iPhone or iPad (iPadOS reports itself as a Mac with touch). Speech there follows the silent switch. */
export function isIos(nav: { userAgent: string; maxTouchPoints?: number }): boolean {
  return /iphone|ipad|ipod/i.test(nav.userAgent) || (/macintosh/i.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1);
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

/** macOS sound-effect voices (Bubbles, Zarvox…): tagged en-US but unusable for cues. Real voices such as Eddy, Flo, Reed or Fred stay. */
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;
/** Apple's character voices (Eddy, Flo, Reed…): real and usable, but listed after a region's standard voice (Paulina, Samantha). */
const CHARACTER = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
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

/** Every usable device voice for the app language, best first: region tier, then quality names, then installed order. Novelty voices are dropped. */
export function rankVoices<V extends VoiceLike>(locale: "en" | "es", voices: readonly V[]): V[] {
  const ranked = voices
    .map((v, order) => ({ v, order }))
    .filter(({ v }) => normLang(v).startsWith(locale) && !NOVELTY.test(baseName(v)))
    .sort((a, b) => {
      const t = tier(locale, a.v) - tier(locale, b.v);
      if (t) return t;
      const q = Number(QUALITY.test(baseName(b.v))) - Number(QUALITY.test(baseName(a.v)));
      if (q) return q;
      const c = Number(CHARACTER.test(baseName(a.v))) - Number(CHARACTER.test(baseName(b.v)));
      return c || a.order - b.order;
    })
    .map(({ v }) => v);
  return ranked;
}

/** Old MacinTalk voices: still listed under "more voices", but too robotic to suggest. */
const ROBOTIC = /^(fred|junior|kathy|ralph)\b/i;

/**
 * The short list the picker shows first. Google's voices (Chrome desktop / Android) sound natural and read
 * numbers in the right language, so when the device has any, only those. Elsewhere (Safari, iOS) the region's
 * standard voices (Paulina, Mónica, Samantha…), without character or robotic ones. Never empty when `ranked` isn't.
 */
export function suggestedVoices<V extends VoiceLike>(ranked: readonly V[]): V[] {
  const google = ranked.filter((v) => /^google\b/i.test(baseName(v)));
  if (google.length) return google;
  const standard = ranked.filter((v) => !CHARACTER.test(baseName(v)) && !ROBOTIC.test(baseName(v)));
  return standard.length ? standard : ranked.slice();
}

/** The saved voice when still installed (any device voice the user picked), else the first suggested voice. */
export function pickVoice<V extends VoiceLike>(locale: "en" | "es", voices: readonly V[], preferredURI?: string): V | undefined {
  const ranked = rankVoices(locale, voices);
  if (preferredURI) {
    const saved = ranked.find((v) => (v.voiceURI ?? v.name) === preferredURI);
    if (saved) return saved;
  }
  return suggestedVoices(ranked)[0];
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

const VOICE_ADDED_KEY = "kaffe.voiceAdded.v1";

/** Device voices the user added to the picker (beyond the suggested ones), per app language. */
export function loadAddedVoices(locale: "en" | "es"): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const o = JSON.parse(localStorage.getItem(VOICE_ADDED_KEY) ?? "{}") as Record<string, unknown>;
    const list = o[locale];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveAddedVoices(locale: "en" | "es", uris: string[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    const o = JSON.parse(localStorage.getItem(VOICE_ADDED_KEY) ?? "{}") as Record<string, unknown>;
    localStorage.setItem(VOICE_ADDED_KEY, JSON.stringify({ ...o, [locale]: [...new Set(uris)] }));
  } catch {
    /* private mode */
  }
}

/** What the picker lists: the suggested voices, then the ones the user added (in ranked order). */
export function pickerVoices<V extends VoiceLike>(ranked: readonly V[], added: readonly string[]): V[] {
  const suggested = suggestedVoices(ranked);
  const extra = ranked.filter((v) => !suggested.includes(v) && added.includes(v.voiceURI || v.name || ""));
  return [...suggested, ...extra];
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

const ES_UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const ES_TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES_HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
const EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function esBelow1000(n: number): string {
  if (n === 100) return "cien";
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r === 0 ? "" : r < 30 ? ES_UNITS[r] : `${ES_TENS[Math.floor(r / 10)]}${r % 10 ? ` y ${ES_UNITS[r % 10]}` : ""}`;
  return [ES_HUNDREDS[h], rest].filter(Boolean).join(" ");
}

function enBelow1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r === 0 ? "" : r < 20 ? EN_UNITS[r] : `${EN_TENS[Math.floor(r / 10)]}${r % 10 ? `-${EN_UNITS[r % 10]}` : ""}`;
  return [h ? `${EN_UNITS[h]} hundred` : "", rest].filter(Boolean).join(" ");
}

/**
 * A whole number (0–999 999) in words, so the speech engine never reads digits in another language
 * ("150" → "ciento cincuenta", not "one hundred fifty", when the browser falls back to an English engine).
 */
export function numberWords(n: number, locale: "en" | "es"): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) return String(n);
  if (n === 0) return locale === "es" ? "cero" : "zero";
  const th = Math.floor(n / 1000);
  const r = n % 1000;
  const below = locale === "es" ? esBelow1000 : enBelow1000;
  const thousands = th === 0 ? "" : locale === "es" ? (th === 1 ? "mil" : `${below(th).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un")} mil`) : `${below(th)} thousand`;
  return [thousands, r ? below(r) : ""].filter(Boolean).join(" ");
}

/** Cue text as it should be heard: numbers in words of the app language; "+" and "·" are read aloud literally by most voices. */
export function speechText(text: string, locale: "en" | "es"): string {
  return text
    .replace(/\s*\+\s*/g, locale === "es" ? " y " : " and ")
    .replace(/\s*·\s*/g, ", ")
    .replace(/\d+/g, (d) => numberWords(Number(d), locale))
    .replace(/\s+/g, " ")
    .trim();
}

let primed = false;
/** The utterance being spoken: Safari and Chrome can garbage-collect an unreferenced one mid-sentence and go silent. */
let current: SpeechSynthesisUtterance | null = null;

/**
 * Unlock speech for later cues. iOS Safari only lets a page speak once speech has started inside a user gesture; the
 * timer's cues fire from the clock, not from a tap, so they stay silent unless a silent utterance is spoken during a
 * tap first. Call it from a tap handler; it does something only the first time.
 */
export function primeSpeech(): void {
  const synth = synthOf();
  if (primed || !synth || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    // Safari 16.4+: a "playback" audio session may let sound through the iPhone's silent switch (not guaranteed for speech).
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    synth.speak(u);
    primed = true;
  } catch {
    /* speech is a nicety */
  }
}

/** For tests only: forget the unlock. */
export function resetSpeechPrimeForTest(): void {
  primed = false;
  current = null;
}

/** Speak one cue (with `voiceURI`, that voice: a preview). No-op when the browser has no speech synthesis. Replaces anything still being spoken. */
export function speak(text: string, locale: "en" | "es", voiceURI?: string): void {
  if (!synthOf() || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    const synth = window.speechSynthesis;
    // iOS leaves the engine paused after the app was in the background or the screen locked; nothing plays until resumed.
    if (synth.paused) synth.resume();
    const u = new SpeechSynthesisUtterance(speechText(text, locale));
    const previous = current;
    current = u;
    u.onend = () => {
      if (current === u) current = null;
    };
    u.lang = speechLang(locale);
    const voice = pickVoice(locale, currentVoices(), voiceURI ?? loadVoicePrefs()[locale]);
    if (voice) {
      u.voice = voice as unknown as SpeechSynthesisVoice;
      u.lang = voice.lang;
    }
    // Chrome can drop the chosen voice (and fall back to the system default, often English) when speak()
    // follows cancel() in the same tick; only cancel when a cue is actually queued, and speak on the next tick.
    // The silent unlock line is never cancelled: on iOS the delayed speak would leave the tap and could be dropped.
    if (previous && (synth.speaking || synth.pending)) {
      synth.cancel();
      setTimeout(() => synth.speak(u), 60);
    } else {
      synth.speak(u);
    }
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
