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
 * Reserved for realtime roast tracking (KAF-60). NOT implemented: nothing produces
 * LiveSample yet; see docs/ROASTER-SYNC.md.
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

/** Future realtime transports. Only "none" exists today. */
export type LiveTransport = "none" | "klog-tail" | "serial" | "wifi";
