/**
 * Browser adapter for first-crack listening: microphone -> AudioWorklet (high-pass + 50 ms frames,
 * every sample, on the audio thread so a hidden or covered tab is not throttled) -> onFrame. Audio never leaves the device and is never recorded.
 */
import { FRAME_S, HIGHPASS_HZ, type Frame } from "./detector";
import { frameWorkletSource } from "./frameMaker";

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

export function createAudioListener(onFrame: (f: Frame) => void): AudioListener {
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let node: AudioWorkletNode | null = null;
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
      if (!ctx.audioWorklet) throw new ListenError("unsupported", "AudioWorklet unavailable");
      const url = URL.createObjectURL(new Blob([frameWorkletSource(HIGHPASS_HZ, FRAME_S)], { type: "text/javascript" }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const src = ctx.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctx, "kaffe-frames", { numberOfInputs: 1, numberOfOutputs: 1 });
      node.port.onmessage = (e: MessageEvent<[number, number, number, number]>) => {
        const [t, rms, peak, full] = e.data;
        onFrame({ t, rms, peak, full });
      };
      // Silent sink: keeps the node pulled by the graph in every browser.
      const mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(node).connect(mute).connect(ctx.destination);
      t0 = performance.now();
    },
    stop() {
      if (node) node.port.onmessage = null;
      node?.disconnect();
      node = null;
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
