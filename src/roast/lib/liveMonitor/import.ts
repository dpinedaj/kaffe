import { klogRoastDateCandidates, matchSessionToLog, type ListenSession } from "../crackListen/session";
import type { RoastLog } from "../klog";

export interface LogFileInfo {
  name: string;
  lastModified: number;
}

/**
 * Slack (s) when comparing a file's modified time with the run start: the roaster/Studio clock and the
 * browser clock can differ slightly. Kaffe heuristic.
 */
export const IMPORT_SLACK_S = 120;

/** Newest .klog modified at or after the run start (minus slack). */
export function pickNewestLogAfter<T extends LogFileInfo>(files: T[], runStartMs: number): T | null {
  let best: T | null = null;
  for (const f of files) {
    if (!/\.klog$/i.test(f.name)) continue;
    if (f.lastModified < runStartMs - IMPORT_SLACK_S * 1000) continue;
    if (!best || f.lastModified > best.lastModified) best = f;
  }
  return best;
}

/** Does the imported log's roast_date line up with this run's charge/start (see matchSessionToLog)? */
export function logMatchesRun(session: ListenSession, log: RoastLog): boolean {
  return matchSessionToLog([session], klogRoastDateCandidates(log.header.roast_date), log.roastEnd) != null;
}
