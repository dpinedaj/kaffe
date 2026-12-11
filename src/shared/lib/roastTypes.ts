import type { FlavorId } from "./knowledge";

/** Roast-intent value types shared by roastIntent (brew + roast) and the roast model (generate). */
export interface FlavorPick {
  id: FlavorId;
  weight: number;
}

export type ZoneId = "zone1" | "zone2" | "zone3";
export type ZoneRole = "drying" | "maillard" | "into-fc" | "after-fc";

export interface ZoneIntent {
  enabled: boolean;
  startS: number;
  endS: number;
  boost: number;
  kp: number;
  kd: number;
  role?: ZoneRole;
  reason?: string;
  /** i18n key for `reason`, so the UI can show it in the current language. */
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
}

export type ZoneSet = Record<ZoneId, ZoneIntent>;
