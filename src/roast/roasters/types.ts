import type { KproProfile } from "../../shared/lib/kpro";
import type { RoastLog } from "../lib/klog";
import type { RoasterInfo } from "../../shared/lib/roasters";

export type PathKind = "profile" | "log" | "status" | "ignore";

/** Everything brand-specific about reading a roaster's files. Browser-safe and pure. */
export interface RoasterAdapter {
  info: RoasterInfo;
  parseProfile(text: string, fileName: string): KproProfile;
  parseLog(text: string, fileName: string): RoastLog;
  /** Classify a path relative to the roaster's own folder (e.g. "roast-profiles/x.kpro"). */
  classifyPath(relPath: string): PathKind;
}

export type SyncEventKind =
  | "profile-added"
  | "profile-removed"
  | "profile-changed"
  | "log-added"
  | "status-changed"
  | "source-up"
  | "source-down";

export interface SyncEvent {
  /** ISO timestamp. */
  at: string;
  roasterId: string;
  serial?: string;
  kind: SyncEventKind;
  file?: string;
  detail?: Record<string, unknown>;
}

/**
 * One realtime roast sample (KAF-60). Only the replay transport produces these today
 * (src/roast/lib/liveMonitor); see docs/LIVE-ROAST.md.
 */
export interface LiveSample {
  /** Seconds since roast start. */
  t: number;
  meanTemp?: number;
  profileTemp?: number;
  ror?: number;
  powerKW?: number;
  fanRPM?: number;
}

/** Realtime transports. Only "replay" (a saved .klog fed as a stream: dev/demo and tests) is implemented. */
export type LiveTransport = "none" | "replay" | "klog-tail" | "serial" | "wifi";
