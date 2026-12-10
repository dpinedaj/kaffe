import type { ScaleDriver, ScaleInfo, ScaleReading } from "./types";

/** True only when the URL carries `?scale=sim` (tests, e2e, demos). Never shown in normal UI paths. */
export function simulatedScaleRequested(search: string = typeof location !== "undefined" ? location.search : ""): boolean {
  return new URLSearchParams(search).get("scale") === "sim";
}

export interface FlowSegment {
  /** Seconds after the first reading. */
  fromS: number;
  toS: number;
  gps: number;
}

/**
 * Fake scale. Weight integrates a programmable flow (g/s) with a little noise; `tare` zeroes it.
 * Default program: a 40 g bloom over 0-10 s and a pour up to ~250 g between 45 s and 75 s.
 * Time is injectable so tests are deterministic.
 */
export class SimulatedScale implements ScaleDriver {
  readonly kind = "sim" as const;
  private grams = 0;
  private flow = 0;
  private t0 = 0;
  private last = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readings = new Set<(r: ScaleReading) => void>();
  private disconnects = new Set<() => void>();
  private program: FlowSegment[];

  constructor(
    program: FlowSegment[] = [
      { fromS: 0, toS: 10, gps: 4 },
      { fromS: 45, toS: 75, gps: 7 },
    ],
    private now: () => number = () => performance.now(),
    private tickMs = 100,
  ) {
    this.program = program;
  }

  setProgram(p: FlowSegment[]) {
    this.program = p;
  }

  /** Advance the model to `nowMs` and emit one reading. Exposed for tests. */
  step(nowMs: number) {
    const dt = Math.max(0, (nowMs - this.last) / 1000);
    const tS = (nowMs - this.t0) / 1000;
    const seg = this.program.find((s) => tS >= s.fromS && tS < s.toS);
    this.flow = seg ? seg.gps : 0;
    this.grams += this.flow * dt;
    this.last = nowMs;
    const noise = Math.sin(nowMs / 97) * 0.05;
    const r: ScaleReading = {
      grams: Math.round((this.grams + noise) * 100) / 100,
      flowGps: Math.round(this.flow * 100) / 100,
      battery: 90,
      timerMs: Math.round(tS * 1000),
      at: nowMs,
    };
    this.readings.forEach((cb) => cb(r));
  }

  async connect(): Promise<ScaleInfo> {
    this.t0 = this.last = this.now();
    this.grams = 0;
    if (this.tickMs > 0) this.timer = setInterval(() => this.step(this.now()), this.tickMs);
    return { name: "BOOKOO SIM", kind: "sim", brand: "BOOKOO", confirmed: true };
  }

  disconnect() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.disconnects.forEach((cb) => cb());
  }

  async tare() {
    this.grams = 0;
  }

  /** Restart the programmed pour from now (the program is relative to this moment). */
  restartProgram() {
    this.t0 = this.now();
  }

  onReading(cb: (r: ScaleReading) => void) {
    this.readings.add(cb);
    return () => void this.readings.delete(cb);
  }
  onDisconnect(cb: () => void) {
    this.disconnects.add(cb);
    return () => void this.disconnects.delete(cb);
  }
}
