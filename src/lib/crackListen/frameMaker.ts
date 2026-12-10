/**
 * Streaming feature maker: 2nd-order high-pass (RBJ cookbook) then fixed-length frames of
 * high-passed RMS, high-passed peak and broadband RMS.
 *
 * Self-contained on purpose (a plain function, no imports, only Math): the browser runs this exact
 * function inside an AudioWorklet via its source text (see audio.ts), and offline tools and tests
 * call it directly, so the live app and the tuning numbers use identical maths.
 */
export type FrameEmit = (t: number, rms: number, peak: number, full: number) => void;

export function makeFrameMaker(sampleRate: number, highPassHz: number, frameS: number) {
  const w0 = (2 * Math.PI * highPassHz) / sampleRate;
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const b1 = -(1 + cos) / a0;
  const b2 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const n = Math.round(sampleRate * frameS);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  let count = 0, sumHp = 0, sumFull = 0, peak = 0, total = 0;
  /** Feed samples; emit(t, rms, peak, full) fires for every completed frame (t = frame end, s). */
  return function push(samples: Float32Array, emit: FrameEmit): void {
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      sumHp += y * y;
      sumFull += x * x;
      const a = Math.abs(y);
      if (a > peak) peak = a;
      total++;
      if (++count === n) {
        emit(total / sampleRate, Math.sqrt(sumHp / n), peak, Math.sqrt(sumFull / n));
        count = 0;
        sumHp = 0;
        sumFull = 0;
        peak = 0;
      }
    }
  };
}

/**
 * AudioWorklet module source: runs makeFrameMaker on the audio thread, so frames keep coming at
 * full rate when the tab is hidden or covered (main-thread timers are throttled there).
 */
export function frameWorkletSource(highPassHz: number, frameS: number): string {
  return `const makeFrameMaker = ${makeFrameMaker.toString()};
class KaffeFrames extends AudioWorkletProcessor {
  constructor() { super(); this.push = makeFrameMaker(sampleRate, ${highPassHz}, ${frameS}); }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.push(ch, (t, rms, peak, full) => this.port.postMessage([t, rms, peak, full]));
    return true;
  }
}
registerProcessor("kaffe-frames", KaffeFrames);`;
}
