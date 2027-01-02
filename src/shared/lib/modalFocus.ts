/**
 * Keyboard focus for a modal layer (Sheet, the backup dialog, an info popover over it). Layers stack, and only the
 * top one reacts to keys.
 */
const FOCUSABLE =
  'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';

// Open layers, top last.
const stack: symbol[] = [];

/**
 * Move focus into `panel` and keep Tab inside it while it is on top. `onEscape`, when given, runs on Escape.
 * Returns the release function, which puts focus back on `returnTo`, or else on what had it before.
 */
export function trapFocus(panel: HTMLElement | null, { onEscape, returnTo }: { onEscape?: () => void; returnTo?: HTMLElement | null } = {}): () => void {
  const me = Symbol("layer");
  stack.push(me);
  const prev = returnTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  const onKey = (e: KeyboardEvent) => {
    if (stack[stack.length - 1] !== me) return;
    if (e.key === "Escape" && onEscape) {
      e.stopPropagation();
      onEscape();
    } else if (e.key === "Tab" && panel) {
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (!panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  window.addEventListener("keydown", onKey, true);
  return () => {
    window.removeEventListener("keydown", onKey, true);
    stack.splice(stack.indexOf(me), 1);
    if (prev && prev.isConnected) prev.focus({ preventScroll: true });
  };
}
