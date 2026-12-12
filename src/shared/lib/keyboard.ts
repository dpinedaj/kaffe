/**
 * On-screen keyboard tracking. iOS Safari (and Android without `interactive-widget=resizes-content`) lays the keyboard
 * over the page without shrinking `dvh`, so bottom sheets and their buttons end up hidden under it. This keeps
 * `--kb` on <html> at the keyboard's height (0 when closed), `--vvh` at the visible height, and sets `data-kb` while
 * the keyboard is open; sheets lift by `--kb` and fit in `--vvh`.
 */

/** Below this the gap is browser chrome (the URL bar collapsing), not a keyboard. */
const MIN_KEYBOARD_PX = 80;

/**
 * Height the keyboard covers at the bottom of the layout viewport, in whole px; 0 when none. While the page is zoomed
 * in (pinch, or iOS zooming into a small field) the visual viewport is smaller for that reason too, so only the screen
 * height the visible area does not fill counts (height × scale), and the pan offset is ignored.
 */
export function keyboardInset(layoutHeight: number, visualHeight: number, visualOffsetTop: number, scale = 1): number {
  const covered = Math.round(scale > 1.01 ? layoutHeight - visualHeight * scale : layoutHeight - visualHeight - visualOffsetTop);
  return covered >= MIN_KEYBOARD_PX ? covered : 0;
}

export function initKeyboardInset(): void {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  if (!vv) return;
  const root = document.documentElement;
  let last = -1;
  let lastH = -1;
  const update = () => {
    const kb = keyboardInset(window.innerHeight, vv.height, vv.offsetTop, vv.scale);
    // The visible height in layout px (zoom undone), for panels that must fit above the keyboard.
    const h = Math.round(vv.height * Math.max(1, vv.scale));
    if (h !== lastH) {
      lastH = h;
      root.style.setProperty("--vvh", `${h}px`);
    }
    if (kb === last) return;
    last = kb;
    root.style.setProperty("--kb", `${kb}px`);
    root.toggleAttribute("data-kb", kb > 0);
  };
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  // A focused field the keyboard just covered is brought back into view once the sheet has moved up.
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.matches("input,textarea,select,[contenteditable]")) return;
    window.setTimeout(() => {
      if (document.activeElement === el) el.scrollIntoView({ block: "nearest" });
    }, 300);
  });
  update();
}
