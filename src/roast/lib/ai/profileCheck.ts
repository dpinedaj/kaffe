import type { MessageKey } from "../../../i18n/en";
import { generateProfile, type RoastIntent } from "../generate";
import { applyIntentPatch } from "./overlayCoach";
import type { ProfileProposal } from "./profileProposal";

export interface ProfileReason {
  key: MessageKey;
  vars?: Record<string, string | number>;
}

export interface ProfileValidation {
  status: "ok" | "warn";
  reasons: ProfileReason[];
}

/**
 * First-crack probe temperature window for a proposal. docs/ROAST-MODEL.md: bean-core first crack sits at 196-205 C
 * and the Kaffelogic probe reads several degrees hotter, so 196-215 C on the probe is plausible. The edges are a Kaffe heuristic.
 */
export const EXPECT_FC_WINDOW = [196, 215] as const;

/**
 * Green check or warning for a roast proposal. Out-of-range or unknown values that were clamped warn, a first-crack
 * temperature outside the window above warns, and a proposal the roast model cannot turn into a curve warns.
 * `base` is the design the proposal would be applied to.
 */
export function validateProfile(p: ProfileProposal, base: RoastIntent): ProfileValidation {
  const reasons: ProfileReason[] = [];
  if (p.adjusted.length) reasons.push({ key: "coach.check.adjusted", vars: { fields: p.adjusted.join(", ") } });
  const merged = applyIntentPatch(base, p.intent);
  if (merged.expectFc !== undefined && (merged.expectFc < EXPECT_FC_WINDOW[0] || merged.expectFc > EXPECT_FC_WINDOW[1])) {
    reasons.push({ key: "coach.check.expectFc", vars: { v: merged.expectFc, lo: EXPECT_FC_WINDOW[0], hi: EXPECT_FC_WINDOW[1] } });
  }
  try {
    generateProfile(merged);
  } catch {
    reasons.push({ key: "coach.check.profileFail" });
  }
  return { status: reasons.length ? "warn" : "ok", reasons };
}
