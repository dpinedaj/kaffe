/**
 * Luci, Kaffe's assistant: a red husky who floats in a corner, opens the AI coach and reacts to what happens in the
 * app. This file is the plain state around Luci: whether Luci is shown on this device, where Luci was carried, the
 * moods the app sends, and which tip fits the screen. Kept free of React so it can be tested in node.
 */

const HIDDEN_KEY = "kaffe.luci.hidden";
const POS_KEY = "kaffe.luci.pos";
/** Automated browsers (Playwright) get the plain coach button unless a spec sets this to "1". */
export const LUCI_E2E_KEY = "kaffe.luci.e2e";
export const LUCI_HIDDEN_EVENT = "kaffe:luci-hidden";
/** The app's nudges: `luciReact("happy")` and Luci reacts, whatever Luci was doing. */
export const LUCI_EVENT = "kaffe:luci";
/** Tests start a scene on cue: `window.dispatchEvent(new CustomEvent("kaffe:luci-play", { detail: "dig" }))`. */
export const LUCI_PLAY_EVENT = "kaffe:luci-play";

export type LuciMood = "happy" | "sad" | "alert" | "think";

export function luciReact(mood: LuciMood): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<LuciMood>(LUCI_EVENT, { detail: mood }));
}

export function loadLuciHidden(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveLuciHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, "1");
    else localStorage.removeItem(HIDDEN_KEY);
  } catch {
    /* private mode: this visit only */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LUCI_HIDDEN_EVENT));
}

/** Where Luci was carried, as an offset in px from the corner (this browser only). */
export type LuciOffset = { dx: number; dy: number };
export const LUCI_HOME: LuciOffset = { dx: 0, dy: 0 };
export const atHome = (o: LuciOffset) => o.dx === 0 && o.dy === 0;

export function loadLuciOffset(): LuciOffset | null {
  try {
    const o = JSON.parse(localStorage.getItem(POS_KEY) ?? "null") as Partial<LuciOffset> | null;
    if (o && Number.isFinite(o.dx) && Number.isFinite(o.dy)) return { dx: o.dx!, dy: o.dy! };
  } catch {
    /* first visit */
  }
  return null;
}

export function saveLuciOffset(o: LuciOffset): void {
  try {
    if (atHome(o)) localStorage.removeItem(POS_KEY);
    else localStorage.setItem(POS_KEY, JSON.stringify(o));
  } catch {
    /* this visit only */
  }
}

/**
 * Keep Luci fully on screen: never past the left or top edge and never below or right of the corner (which already
 * sits above the safe area). `corner` is the figure's top-left with no offset; the corner is pinned bottom right, so
 * the far edges take care of themselves.
 */
export function clampOffset(o: LuciOffset, corner: { x: number; y: number }, margin = 8): LuciOffset {
  return {
    dx: Math.round(Math.min(0, Math.max(margin - corner.x, o.dx))),
    dy: Math.round(Math.min(0, Math.max(margin - corner.y, o.dy))),
  };
}

/** The screen Luci is on, as the shell knows it. */
export type LuciScreen = "brew" | "plan" | "roast" | "review" | "library" | "science";

/** The i18n key of the tip for a screen. */
export function luciTipKey(screen: LuciScreen): `luci.tip.${LuciScreen}` {
  return `luci.tip.${screen}`;
}
