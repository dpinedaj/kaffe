/** Tuned = the technique picked for this coffee. Everyday = the method's simple daily technique. */
export type TechniqueMode = "tuned" | "everyday";

/**
 * The cook's global Tuned / Everyday preference. Unset means Tuned, so anyone who used Kaffe before the
 * Everyday mode existed sees no change; only the first-run question on the welcome screen sets it.
 */
const KEY = "kaffe.brewStyle";

export function loadBrewStyle(): TechniqueMode {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "everyday" ? "everyday" : "tuned";
  } catch {
    return "tuned";
  }
}

export function saveBrewStyle(mode: TechniqueMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* private mode */
  }
}
