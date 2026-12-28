import type { Frame } from "./detector";
import { MAX_SESSIONS } from "../../../shared/lib/storage";

/** A first-crack listening session. Only the level trace and the user's marks are stored, never audio. */
export interface ListenSession {
  id: string;
  /** ISO time listening started. */
  startedAt: string;
  /** ISO time the user pressed Charge. */
  chargeAt?: string;
  profileName?: string;
  /** Expected first crack, seconds from charge (from the profile). */
  expectedFcS?: number;
  expectedFcTemp?: number;
  /** `t` is seconds since startedAt. */
  alerts: { t: number; at: string; outcome: "marked" | "dismissed" | "open" }[];
  marks: { t: number; at: string; source: "alert" | "manual" }[];
  /** Level trace, one point per second. */
  trace: { t: number; rms: number; full: number }[];
  /** Detector version that produced the alerts. */
  detector: string;
}

export const SESSIONS_KEY = "kaffe.listenSessions";
/** How many sessions the device keeps. Defined once in shared/lib/storage. */
export { MAX_SESSIONS };
/** How far a log's roast_date may be from the session's charge, seconds. Kaffe heuristic. */
export const MATCH_WINDOW_S = 600;

/** Newest first, capped. Pure. */
export function upsertSession(list: ListenSession[], s: ListenSession): ListenSession[] {
  const rest = list.filter((x) => x.id !== s.id);
  return [s, ...rest].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, MAX_SESSIONS);
}

export function loadSessions(): ListenSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as ListenSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(s: ListenSession): ListenSession[] {
  const next = upsertSession(loadSessions(), s);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: the session still works in memory */
  }
  return next;
}

export function exportSessionJson(session: ListenSession): string {
  return JSON.stringify(session, null, 2);
}

/** Averages frames into one trace point per whole second. */
export function createTraceRecorder() {
  const trace: ListenSession["trace"] = [];
  let sec = -1;
  let n = 0;
  let rms = 0;
  let full = 0;
  const flush = () => {
    if (n > 0) trace.push({ t: sec, rms: rms / n, full: full / n });
    n = 0;
    rms = 0;
    full = 0;
  };
  return {
    add(f: Frame) {
      const s = Math.floor(f.t);
      if (s !== sec) {
        flush();
        sec = s;
      }
      n++;
      rms += f.rms;
      full += f.full;
    },
    /** Trace including the second still being filled. */
    snapshot() {
      const copy = [...trace];
      if (n > 0) copy.push({ t: sec, rms: rms / n, full: full / n });
      return copy;
    },
  };
}

function ms(iso: string | undefined): number {
  return iso ? Date.parse(iso) : NaN;
}

/** Seconds from the session start to charge, if charge was pressed. */
export function chargeOffsetS(s: ListenSession): number | null {
  const c = ms(s.chargeAt);
  const st = ms(s.startedAt);
  return Number.isFinite(c) && Number.isFinite(st) ? (c - st) / 1000 : null;
}

/**
 * Session whose charge (else start) is within +-10 min of a log's roast_date. `roastStart` may be
 * several ISO candidates because klog dates (dd/mm vs mm/dd) are ambiguous. If roast_date turns out to
 * be the roast end, `roastEndS` lets a charge `roastEndS` earlier match too. Closest wins.
 */
export function matchSessionToLog(
  sessions: ListenSession[],
  roastStart: string | string[],
  roastEndS = 0,
): ListenSession | null {
  const starts = (Array.isArray(roastStart) ? roastStart : [roastStart]).map(ms).filter(Number.isFinite);
  let best: ListenSession | null = null;
  let bestD = Infinity;
  for (const s of sessions) {
    const at = ms(s.chargeAt) || ms(s.startedAt);
    if (!Number.isFinite(at)) continue;
    for (const start of starts) {
      for (const d of [Math.abs(at - start), Math.abs(at + roastEndS * 1000 - start)]) {
        if (d <= MATCH_WINDOW_S * 1000 && d < bestD) {
          best = s;
          bestD = d;
        }
      }
    }
  }
  return best;
}

/** Candidate ISO times for a klog `roast_date` such as "11/09/2026 03:01:35 UTC" (day/month order unknown). */
export function klogRoastDateCandidates(raw: string | undefined): string[] {
  if (!raw) return [];
  const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) {
    const d = Date.parse(raw);
    return Number.isFinite(d) ? [new Date(d).toISOString()] : [];
  }
  const [a, b, y, hh, mm, ss] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number);
  const out: string[] = [];
  for (const [day, mon] of [[a, b], [b, a]]) {
    if (mon < 1 || mon > 12 || day < 1 || day > 31) continue;
    out.push(new Date(Date.UTC(y, mon - 1, day, hh, mm, ss)).toISOString());
  }
  return out;
}

/** Alert and mark times in roast time (relative to charge when known, else to listen start). */
export function sessionRoastTimes(s: ListenSession): { alertS: number | null; markS: number | null } {
  const off = chargeOffsetS(s) ?? 0;
  const first = s.alerts[0];
  const mark = s.marks[0];
  return { alertS: first ? first.t - off : null, markS: mark ? mark.t - off : null };
}
