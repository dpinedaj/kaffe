/**
 * Corrections to the generated catalogue (`grinders.catalog.ts`). The repo has no generator for that file, so
 * nothing is edited there: every change is listed here with its source, and survives a regenerated catalogue.
 * Evidence: docs/research/grinder-settings.md. Rules: docs/BREW.md, "Grinder numbers".
 */

/**
 * Mills whose dial reads number.tick ("3.2 is the 3rd number, 2nd tick") but were catalogued as whole clicks.
 * Their bands are multiplied by `perNumber` to count ticks. Ten ticks per number is a reading of the published
 * ranges, which use every digit 0–9.
 * https://honestcoffeeguide.com/1zpresso-zp6-grind-settings/
 * https://honestcoffeeguide.com/1zpresso-zp6-special-grind-settings/
 */
export const UNIT_FIXES: Readonly<Record<string, { kind: "ticks"; unit: string; perNumber: number }>> = {
  "1zpresso-zp6": { kind: "ticks", unit: "number.tick from zero", perNumber: 10 },
  "1zpresso-zp6-special": { kind: "ticks", unit: "number.tick from zero", perNumber: 10 },
};

/**
 * Added to Kaffe's number on the V60 band only (the evidence is pour-over), in the mill's own notches.
 * The size inside the published range is a Kaffe heuristic.
 */
export const V60_START_SHIFTS: Readonly<Record<string, { notches: number; source: string }>> = {
  // Medium V60 21 → 24 clicks. Published 24–27.
  "comandante-c40": { notches: 3, source: "https://cupnote.com" },
  // Medium V60 18 → 15 clicks. Published 13–16.
  "timemore-c2": { notches: -3, source: "https://honestcoffeeguide.com/timemore-c2" },
  // Medium V60 21 → 24, six half settings. Published 23–25.
  "baratza-encore-esp": { notches: 6, source: "https://pouroverpro.com" },
  // Medium V60 2.9 → 4.0. Published 4.0–5.0.
  "1zpresso-zp6": { notches: 11, source: "https://caferatio.com" },
  // Medium V60 3.7 → 4.5. Published 4.0–5.0.
  "1zpresso-zp6-special": { notches: 8, source: "https://caferatio.com" },
};
