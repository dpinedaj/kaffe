import type { Locale } from "../../i18n/translate";
import { finestSetting, notchFor, nudgeCorrection, snapSetting, type Correction, type GrindSetting } from "../lib/grinders";

/** The number one press of − (-1) or + (1) leads to. */
export function stepped(setting: GrindSetting, current: Correction, dir: -1 | 1): number {
  const next = nudgeCorrection(setting, current, dir);
  if (next === current) return setting.at;
  const notch = notchFor(setting.grinder.kind);
  return Math.max(finestSetting(setting.grinder), snapSetting(setting.at, setting.grinder.kind) + dir * notch);
}

/** Setting labels are kept as "24 clicks · 15–25"; Spanish reads "clics". */
export function localClicks(text: string, locale: Locale): string {
  return locale === "es" ? text.replace(/\bclicks\b/g, "clics") : text;
}
