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
}

/** Preferred speech language tag for the app language: en-US, es-419 (Latin American Spanish). */
export function speechLang(locale: "en" | "es"): string {
  return locale === "es" ? "es-419" : "en-US";
}

/** Best installed voice for the app language: exact tag, then Latin American regions, then any voice of the language. */
export function pickVoice<V extends VoiceLike>(locale: "en" | "es", voices: readonly V[]): V | undefined {
  const lang = (v: V) => v.lang.replace("_", "-").toLowerCase();
  const prefs = locale === "es" ? ["es-419", "es-mx", "es-us", "es-co", "es-ar"] : ["en-us", "en-gb"];
  for (const p of prefs) {
    const hit = voices.find((v) => lang(v) === p);
    if (hit) return hit;
  }
  return voices.find((v) => lang(v).startsWith(locale));
}

/** Speak one cue. No-op when the browser has no speech synthesis. Replaces anything still being spoken. */
export function speak(text: string, locale: "en" | "es"): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
  try {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(locale);
    const voice = pickVoice(locale, synth.getVoices());
    if (voice) u.voice = voice as unknown as SpeechSynthesisVoice;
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
