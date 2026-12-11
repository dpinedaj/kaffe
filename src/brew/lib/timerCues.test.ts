import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "../../i18n/translate";
import type { BrewStep } from "./brewCatalogue";
import { cueHaptic, cueText, pickVoice, rankVoices, isIos, primeSpeech, resetSpeechPrimeForTest, speak, speechLang, speechText, numberWords, pickerVoices, suggestedVoices } from "./timerCues";

const step = (over: Partial<BrewStep>): BrewStep => ({ at: "0:00", title: "Stir", detail: "", ...over });
const say = (locale: "en" | "es") => (key: "cue.pour" | "cue.wait" | "cue.done", vars?: Record<string, string | number>) => translate(locale, key, vars);

describe("timer cues", () => {
  it("says pours as a scale target, other steps by title, plus wait and done", () => {
    expect(cueText({ type: "step", step: step({ kind: "pour", toG: 150 }) }, say("en"))).toBe("Pour to 150 grams");
    expect(cueText({ type: "step", step: step({ kind: "bloom", toG: 45 }) }, say("es"))).toBe("Vierte hasta 45 gramos");
    expect(cueText({ type: "step", step: step({ kind: "open", title: "Open the valve" }) }, say("en"))).toBe("Open the valve");
    expect(cueText({ type: "wait" }, say("en"))).toBe("Wait");
    expect(cueText({ type: "wait" }, say("es"))).toBe("Espera");
    expect(cueText({ type: "done" }, say("en"))).toBe("Done");
  });

  it("ties a vibration pattern to every cue", () => {
    expect(cueHaptic({ type: "step", step: step({ kind: "pour", toG: 50 }) })).toBe(120);
    expect(cueHaptic({ type: "step", step: step({ kind: "open" }) })).toBe(80);
    expect(cueHaptic({ type: "wait" })).toBe(60);
    expect(cueHaptic({ type: "done" })).toEqual([120, 80, 120]);
  });

  it("picks the best voice, preferring es-419 for Spanish", () => {
    expect(speechLang("es")).toBe("es-419");
    expect(speechLang("en")).toBe("en-US");
    const voices = [{ lang: "es-ES" }, { lang: "es_MX" }, { lang: "es-419" }, { lang: "en-GB" }, { lang: "en-US" }];
    expect(pickVoice("es", voices)).toEqual({ lang: "es-419" });
    expect(pickVoice("es", [{ lang: "es-ES" }, { lang: "es_MX" }])).toEqual({ lang: "es_MX" });
    expect(pickVoice("es", [{ lang: "es-ES" }])).toEqual({ lang: "es-ES" });
    expect(pickVoice("en", voices)).toEqual({ lang: "en-US" });
    expect(pickVoice("en", [{ lang: "fr-FR" }])).toBeUndefined();
  });

  it("ranks Latin American voices before Spain, quality first, novelty excluded", () => {
    const voices = [
      { lang: "es-ES", name: "Monica" },
      { lang: "es-MX", name: "Bubbles", voiceURI: "bubbles" },
      { lang: "es-MX", name: "Paulina", voiceURI: "paulina" },
      { lang: "es-MX", name: "Paulina (Enhanced)", voiceURI: "paulina-e" },
      { lang: "es_US", name: "Juan", voiceURI: "juan-us" },
      { lang: "es-419", name: "Zarvox", voiceURI: "zarvox" },
      { lang: "en-US", name: "Samantha" },
    ];
    expect(rankVoices("es", voices).map((v) => v.name)).toEqual([
      "Paulina (Enhanced)",
      "Paulina",
      "Juan",
      "Monica",
    ]);
    expect(rankVoices("en", voices).map((v) => v.name)).toEqual(["Samantha"]);
    expect(rankVoices("en", [{ lang: "en-GB", name: "Daniel" }, { lang: "en-US", name: "Alex" }]).map((v) => v.name)).toEqual(["Alex", "Daniel"]);
  });

  it("honours a saved voice when installed, else falls back to the best", () => {
    const voices = [
      { lang: "es-MX", name: "Paulina", voiceURI: "paulina" },
      { lang: "es-ES", name: "Monica", voiceURI: "monica" },
    ];
    expect(pickVoice("es", voices, "monica")?.name).toBe("Monica");
    expect(pickVoice("es", voices, "gone")?.name).toBe("Paulina");
    expect(pickVoice("es", [{ lang: "es-MX", name: "Zarvox" }])).toBeUndefined();
    expect(pickVoice("es", [{ lang: "fr-FR", name: "Thomas" }], "x")).toBeUndefined();
  });

  it("is a no-op without speech synthesis", () => {
    expect(() => speak("Wait", "en")).not.toThrow();
  });
});

describe("speechText", () => {
  it("reads + and · as words and pauses", () => {
    expect(speechText("Romper + retirar espuma", "es")).toBe("Romper y retirar espuma");
    expect(speechText("Break + skim", "en")).toBe("Break and skim");
    expect(speechText("Llenar · flujo bajo", "es")).toBe("Llenar, flujo bajo");
  });
});

describe("numberWords", () => {
  it("spells Spanish numbers", () => {
    const es = (n: number) => numberWords(n, "es");
    expect([0, 1, 15, 16, 21, 22, 30, 45, 99, 100, 101, 150, 200, 251, 500, 999].map(es)).toEqual([
      "cero", "uno", "quince", "dieciséis", "veintiuno", "veintidós", "treinta", "cuarenta y cinco", "noventa y nueve",
      "cien", "ciento uno", "ciento cincuenta", "doscientos", "doscientos cincuenta y uno", "quinientos", "novecientos noventa y nueve",
    ]);
    expect([1000, 1500, 2001, 21000].map(es)).toEqual(["mil", "mil quinientos", "dos mil uno", "veintiún mil"]);
  });
  it("spells English numbers", () => {
    const en = (n: number) => numberWords(n, "en");
    expect([0, 13, 45, 100, 150, 251, 1500].map(en)).toEqual([
      "zero", "thirteen", "forty-five", "one hundred", "one hundred fifty", "two hundred fifty-one", "one thousand five hundred",
    ]);
  });
  it("is used for spoken cues", () => {
    expect(speechText("Vierte hasta 150 gramos", "es")).toBe("Vierte hasta ciento cincuenta gramos");
    expect(speechText("Pour to 251 grams", "en")).toBe("Pour to two hundred fifty-one grams");
  });
});

describe("Spanish voices", () => {
  const v = (name: string, lang: string) => ({ name, lang, voiceURI: name });
  it("offers only Google voices when the browser has them, Latin American first", () => {
    const list = [v("Paulina", "es-MX"), v("Google español", "es-ES"), v("Mónica", "es-ES"), v("Google español de Estados Unidos", "es-US"), v("Samantha", "en-US")];
    expect(suggestedVoices(rankVoices("es", list)).map((x) => x.name)).toEqual(["Google español de Estados Unidos", "Google español"]);
    expect(pickVoice("es", list)?.name).toBe("Google español de Estados Unidos");
    // A device voice picked under "more voices" is still honoured.
    expect(pickVoice("es", list, "Paulina")?.name).toBe("Paulina");
    expect(rankVoices("es", list).map((x) => x.name)).toContain("Mónica");
  });
  it("suggests the standard voices where there is no Google voice (Safari, iOS)", () => {
    const list = [v("Eddy (Spanish (Mexico))", "es-MX"), v("Mónica", "es-ES"), v("Paulina", "es-MX")];
    expect(suggestedVoices(rankVoices("es", list)).map((x) => x.name)).toEqual(["Paulina", "Mónica"]);
    expect(suggestedVoices(rankVoices("en", [v("Fred", "en-US"), v("Samantha", "en-US"), v("Google US English", "en-US")])).map((x) => x.name)).toEqual(["Google US English"]);
    expect(suggestedVoices(rankVoices("en", [v("Fred", "en-US"), v("Samantha", "en-US")])).map((x) => x.name)).toEqual(["Samantha"]);
  });
});

describe("English voices", () => {
  it("keeps Apple's real voices (Eddy, Flo, Reed, Fred…) and drops only sound-effect ones", () => {
    const names = ["Eddy (English (United States))", "Flo (English (United Kingdom))", "Reed (English (United States))", "Fred", "Samantha", "Rishi", "Bubbles", "Zarvox", "Bad News"];
    const voices = names.map((name) => ({ name, lang: name.includes("United Kingdom") ? "en-GB" : name === "Rishi" ? "en-IN" : "en-US" }));
    const kept = rankVoices("en", voices).map((v) => v.name);
    expect(kept).toEqual(["Fred", "Samantha", "Eddy (English (United States))", "Reed (English (United States))", "Rishi", "Flo (English (United Kingdom))"]);
  });
});

describe("character voices", () => {
  it("come after the region's standard voice, so Paulina is the Spanish default without Google voices", () => {
    const es = [{ name: "Eddy (Spanish (Mexico))", lang: "es-MX" }, { name: "Flo (Spanish (Mexico))", lang: "es-MX" }, { name: "Paulina", lang: "es-MX" }, { name: "Mónica", lang: "es-ES" }];
    expect(rankVoices("es", es).map((v) => v.name)).toEqual(["Paulina", "Eddy (Spanish (Mexico))", "Flo (Spanish (Mexico))", "Mónica"]);
  });
});

describe("picker voices", () => {
  const v = (name: string, lang: string) => ({ name, lang, voiceURI: name });
  const device = [v("Paulina", "es-MX"), v("Mónica", "es-ES"), v("Google español", "es-ES"), v("Google español de Estados Unidos", "es-US"), v("Eddy (Spanish (Mexico))", "es-MX")];
  it("lists the suggested voices, then only the ones the user added", () => {
    const ranked = rankVoices("es", device);
    expect(pickerVoices(ranked, []).map((x) => x.name)).toEqual(["Google español de Estados Unidos", "Google español"]);
    expect(pickerVoices(ranked, ["Mónica", "Paulina", "Not installed"]).map((x) => x.name)).toEqual([
      "Google español de Estados Unidos",
      "Google español",
      "Paulina",
      "Mónica",
    ]);
  });
});

describe("speech on iOS Safari", () => {
  class FakeUtterance {
    text: string;
    volume = 1;
    lang = "";
    voice: unknown = null;
    onend: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  function fakeSynth(paused = false) {
    const synth = {
      paused,
      speaking: false,
      pending: false,
      spoken: [] as FakeUtterance[],
      speak(u: FakeUtterance) {
        this.spoken.push(u);
        this.speaking = true;
      },
      resume: vi.fn(),
      cancel: vi.fn(),
      getVoices: () => [],
    };
    vi.stubGlobal("window", { speechSynthesis: synth });
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    return synth;
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSpeechPrimeForTest();
  });

  it("primes once with a silent utterance, so cues from the clock may speak later", () => {
    const synth = fakeSynth();
    primeSpeech();
    primeSpeech();
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0].volume).toBe(0);
  });
  it("resumes an engine iOS left paused before speaking a cue", () => {
    const synth = fakeSynth(true);
    speak("Vierte hasta 45 g", "es");
    expect(synth.resume).toHaveBeenCalled();
    expect(synth.spoken.map((u) => u.text)).toEqual(["Vierte hasta cuarenta y cinco g"]);
  });
  it("speaks a Test right away after the unlock line, still inside the tap", () => {
    const synth = fakeSynth();
    primeSpeech();
    speak("Prueba", "es");
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(synth.spoken.map((u) => u.text)).toEqual([" ", "Prueba"]);
  });
  it("still replaces a cue that is being spoken", () => {
    vi.useFakeTimers();
    const synth = fakeSynth();
    speak("Uno", "es");
    speak("Dos", "es");
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(synth.spoken.map((u) => u.text)).toEqual(["Uno", "Dos"]);
    vi.useRealTimers();
  });
  it("tells iPhone and iPad (which reports itself as a Mac with touch) apart from a Mac", () => {
    expect(isIos({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1" })).toBe(true);
    expect(isIos({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile" })).toBe(false);
  });
  it("does nothing without speech synthesis", () => {
    expect(() => primeSpeech()).not.toThrow();
  });
});
