/**
 * Learning mode: when on, the explanations that normally sit behind an (i) button are shown inline.
 * Off by default; stored on this device like the other preferences.
 */
const KEY = "kaffe.learning";
export const LEARNING_EVENT = "kaffe:learning";

export function loadLearning(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function saveLearning(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* private mode */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LEARNING_EVENT));
}
