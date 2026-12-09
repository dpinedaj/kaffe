/**
 * Browser adapter for first-crack listening: microphone -> high-pass + broadband analysers ->
 * one Frame every 50 ms. Audio never leaves the device and is never recorded.
 */
import { FRAME_S, HIGHPASS_HZ, type Frame } from "./detector";

export type ListenErrorCode = "denied" | "nomic" | "unsupported" | "other";

export class ListenError extends Error {
  code: ListenErrorCode;
  constructor(code: ListenErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface AudioListener {
  start(): Promise<void>;
  stop(): void;
  /** Seconds since start(), same clock as Frame.t. */
  elapsed(): number;
  /** Short beep (3 x 120 ms, 1.2 kHz); needs the context started from a user gesture. */
  beep(): void;
}

function stats(buf: Float32Array): { rms: number; peak: number } {
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i];
    sum += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  return { rms: Math.sqrt(sum / buf.length), peak };
}

export function createAudioListener(onFrame: (f: Frame) => void): AudioListener {
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let t0 = 0;

  return {
    async start() {
      if (!navigator.mediaDevices?.getUserMedia) throw new ListenError("unsupported", "getUserMedia unavailable");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      } catch (e) {
        const name = (e as DOMException)?.name;
        if (name === "NotAllowedError" || name === "SecurityError") throw new ListenError("denied", String(e));
        if (name === "NotFoundError" || name === "OverconstrainedError") throw new ListenError("nomic", String(e));
        throw new ListenError("other", String(e));
      }
      ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = HIGHPASS_HZ;
      hp.Q.value = Math.SQRT1_2;
      const hpAn = ctx.createAnalyser();
      hpAn.fftSize = 2048;
      const fullAn = ctx.createAnalyser();
      fullAn.fftSize = 2048;
      src.connect(hp);
      hp.connect(hpAn);
      src.connect(fullAn);
      const a = new Float32Array(hpAn.fftSize);
      const b = new Float32Array(fullAn.fftSize);
      t0 = performance.now();
      timer = setInterval(() => {
        hpAn.getFloatTimeDomainData(a);
        fullAn.getFloatTimeDomainData(b);
        const h = stats(a);
        onFrame({ t: (performance.now() - t0) / 1000, rms: h.rms, peak: h.peak, full: stats(b).rms });
      }, FRAME_S * 1000);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      void ctx?.close();
      ctx = null;
    },
    elapsed() {
      return (performance.now() - t0) / 1000;
    },
    beep() {
      if (!ctx) return;
      const c = ctx;
      const now = c.currentTime;
      for (let i = 0; i < 3; i++) {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.frequency.value = 1200;
        gain.gain.value = 0.3;
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + i * 0.24);
        osc.stop(now + i * 0.24 + 0.12);
      }
    },
  };
}

/** Haptic alert where supported (not iOS Safari). */
export function vibrateAlert(): void {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    /* ignore */
  }
}

/** Keeps the screen on; returns a release function. Silently does nothing where unsupported. */
export async function holdWakeLock(): Promise<() => void> {
  try {
    const lock = await navigator.wakeLock?.request("screen");
    return () => void lock?.release().catch(() => {});
  } catch {
    return () => {};
  }
}
