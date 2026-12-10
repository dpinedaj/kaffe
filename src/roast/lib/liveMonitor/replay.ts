import { KLOG_COL, rowValueAtTime, type RoastLog } from "../klog";
import type { LiveSample } from "../../roasters/types";
import { createLiveMonitor, type LiveMonitor, type MonitorEvent } from "./monitor";
import type { KproProfile } from "../../../shared/lib/kpro";

/** Resample a parsed .klog to a fixed step (default 1 s) as a fake live stream, up to roast end. */
export function samplesFromLog(log: RoastLog, stepS = 1): LiveSample[] {
  const out: LiveSample[] = [];
  const end = log.roastEnd > 0 ? log.roastEnd : (log.rows[log.rows.length - 1]?.[KLOG_COL.time] ?? 0);
  for (let t = 0; t <= end + 1e-9; t += stepS) {
    const v = (col: number) => rowValueAtTime(log.rows, col, t) ?? undefined;
    const meanTemp = v(KLOG_COL.meanTemp);
    if (meanTemp == null) continue;
    out.push({
      t,
      meanTemp,
      profileTemp: v(KLOG_COL.profile),
      ror: v(KLOG_COL.actualROR),
      powerKW: v(KLOG_COL.powerKW),
      fanRPM: v(KLOG_COL.actualFanRPM),
    });
  }
  return out;
}

export interface ReplayOptions {
  /** Playback speed factor; 1 = real time. Ignored when `instant`. */
  speed?: number;
  /** Deliver every sample synchronously (tests). */
  instant?: boolean;
  /** Seconds between samples (default 1). */
  stepS?: number;
}

export interface ReplayHandle {
  stop(): void;
  done: Promise<void>;
}

/**
 * Replay transport: feeds a parsed .klog to `onSample` as a timed stream. The log's marked first crack is
 * delivered through `onMark` when the stream reaches it. This is the only live transport implemented
 * (dev/demo and tests); there is no real roaster transport.
 */
export function replayLog(
  log: RoastLog,
  onSample: (s: LiveSample) => void,
  onMark: (kind: "fc", t: number) => void,
  opts: ReplayOptions = {},
): ReplayHandle {
  const samples = samplesFromLog(log, opts.stepS ?? 1);
  let fcSent = false;
  const deliver = (s: LiveSample) => {
    onSample(s);
    if (!fcSent && log.firstCrack != null && s.t >= log.firstCrack) {
      fcSent = true;
      onMark("fc", log.firstCrack);
    }
  };
  if (opts.instant) {
    samples.forEach(deliver);
    return { stop() {}, done: Promise.resolve() };
  }
  const speed = Math.max(0.1, opts.speed ?? 1);
  const stepMs = ((opts.stepS ?? 1) * 1000) / speed;
  let i = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let resolve!: () => void;
  const done = new Promise<void>((r) => (resolve = r));
  const tick = () => {
    if (i >= samples.length) return resolve();
    deliver(samples[i++]);
    timer = setTimeout(tick, stepMs);
  };
  tick();
  return {
    stop() {
      if (timer) clearTimeout(timer);
      resolve();
    },
    done,
  };
}

/** Run the whole log through a fresh monitor instantly. Used by tests. */
export function runMonitorOnLog(
  log: RoastLog,
  profile: KproProfile | null,
): { monitor: LiveMonitor; events: MonitorEvent[] } {
  const monitor = createLiveMonitor(profile);
  const events: MonitorEvent[] = [];
  replayLog(
    log,
    (s) => events.push(...monitor.push(s)),
    (_k, t) => monitor.markFc(t),
    { instant: true },
  );
  monitor.end(log.roastEnd);
  return { monitor, events };
}
