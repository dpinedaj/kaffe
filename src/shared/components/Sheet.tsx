import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n/LocaleContext";
import { prefersReducedMotion } from "../lib/motion";
import { shouldDismiss } from "../lib/sheetDrag";

/** Exit animation length; keep in step with `duration-300` below. */
const EXIT_MS = 300;
const FOCUSABLE =
  'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';

// Open sheets, top last: only the top one reacts to Escape and Tab.
const stack: symbol[] = [];
let lockCount = 0;
let lockedStyle: { overflow: string; paddingRight: string } | null = null;
/** Close callbacks of all currently mounted sheets. closeAllSheets() runs them all. */
const sheetCloseFns: (() => void)[] = [];

function lockScroll() {
  if (lockCount++ > 0) return;
  const b = document.body;
  lockedStyle = { overflow: b.style.overflow, paddingRight: b.style.paddingRight };
  const bar = window.innerWidth - document.documentElement.clientWidth;
  b.style.overflow = "hidden";
  if (bar > 0) b.style.paddingRight = `${bar}px`;
}
function unlockScroll() {
  if (--lockCount > 0 || !lockedStyle) return;
  document.body.style.overflow = lockedStyle.overflow;
  document.body.style.paddingRight = lockedStyle.paddingRight;
  lockedStyle = null;
}

/** Close all currently open sheets (e.g. when opening science or navigating). */
export async function closeAllSheets(): Promise<void> {
  const fns = [...sheetCloseFns];
  sheetCloseFns.length = 0;
  for (const fn of fns) fn();
  // Allow exit animations to start.
  if (!prefersReducedMotion() && fns.length > 0) {
    await new Promise((r) => setTimeout(r, EXIT_MS));
  }
}

const SheetCloseContext = createContext<(() => void) | null>(null);
/** Close the enclosing Sheet with its exit animation (calls the Sheet's onClose afterwards). */
export function useSheetClose(): () => void {
  const close = useContext(SheetCloseContext);
  if (!close) throw new Error("useSheetClose must be used inside a Sheet");
  return close;
}

/**
 * Modal sheet. Phones: bottom sheet with a grab handle, springy slide-up, drag down to dismiss. sm and up: centered
 * dialog with fade/scale. Mark a header with `data-sheet-drag` to make it a drag handle too.
 * `children` may be a function receiving `close`, which animates out and then calls `onClose`.
 */
export function Sheet({
  open = true,
  onClose,
  label,
  labelledBy,
  className = "max-h-[88vh] max-w-lg bg-card",
  padBottom = "pb-[env(safe-area-inset-bottom)]",
  z = "z-[100]",
  scrimClassName = "bg-black/60",
  children,
}: {
  /** Parent-driven visibility; leave out when the parent mounts the Sheet only while open. */
  open?: boolean;
  onClose: () => void;
  /** aria-label, when there is no visible heading to point `labelledBy` at. */
  label?: string;
  /** id of the heading element inside the sheet. */
  labelledBy?: string;
  /** Panel size and background, e.g. "max-h-[92vh] max-w-xl bg-card". */
  className?: string;
  padBottom?: string;
  /** Tailwind z-index class; must stack above whatever the sheet opens from. */
  z?: string;
  scrimClassName?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(() => prefersReducedMotion());
  const panel = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  const sheetMe = useRef<symbol | null>(null);
  onCloseRef.current = onClose;

  // Mount / unmount around the enter and exit animations.
  useEffect(() => {
    if (open) {
      closing.current = false;
      setMounted(true);
      if (prefersReducedMotion()) {
        setVisible(true);
        return;
      }
      let b = 0;
      const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setVisible(true))));
      return () => {
        cancelAnimationFrame(a);
        cancelAnimationFrame(b);
      };
    }
    setVisible(false);
    if (prefersReducedMotion()) {
      setMounted(false);
      return;
    }
    const tid = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(tid);
  }, [open]);

  const closeTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setVisible(false);
    // The mounted effect's cleanup removes this sheet from stack/sheetCloseFns when it unmounts.
    if (prefersReducedMotion()) onCloseRef.current();
    else closeTimer.current = window.setTimeout(() => onCloseRef.current(), EXIT_MS);
  }, []);

  // Scroll lock, Escape, focus in and back out.
  useEffect(() => {
    if (!mounted) return;
    const me = Symbol("sheet");
    sheetMe.current = me;
    stack.push(me);
    sheetCloseFns.push(close);
    lockScroll();
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const p = panel.current;
    if (p && !p.contains(document.activeElement)) p.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "Tab" && p) {
        const items = Array.from(p.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === p)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        } else if (!p.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      stack.splice(stack.indexOf(me), 1);
      sheetCloseFns.splice(sheetCloseFns.indexOf(close), 1);
      unlockScroll();
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, [mounted, close]);

  // Drag down on the handle or any [data-sheet-drag] header (phones only, not under reduced motion).
  const drag = useRef<{ y0: number; lastY: number; lastT: number; v: number; dy: number } | null>(null);
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = panel.current;
    const target = e.target as HTMLElement;
    if (!el || e.button > 0 || prefersReducedMotion() || window.matchMedia("(min-width: 640px)").matches) return;
    if (!target.closest("[data-sheet-drag]") || target.closest("button,a,input,select,textarea,label")) return;
    drag.current = { y0: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0, dy: 0 };
    el.style.transition = "none";
    el.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const el = panel.current;
    if (!d || !el) return;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.v = 0.6 * d.v + 0.4 * ((e.clientY - d.lastY) / dt);
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    d.dy = Math.max(0, e.clientY - d.y0);
    el.style.translate = `0 ${d.dy}px`;
  }
  function endDrag(e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const d = drag.current;
    const el = panel.current;
    if (!d || !el) return;
    drag.current = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const dismiss = !cancelled && shouldDismiss(d.dy, el.getBoundingClientRect().height, d.v);
    // Clearing the inline styles lets the class transition run from the finger position to open or closed.
    el.style.transition = "";
    el.style.translate = "";
    if (dismiss) close();
  }

  if (!mounted) return null;
  const state = visible
    ? "translate-y-0 sm:scale-100 sm:opacity-100"
    : "translate-y-full sm:translate-y-0 sm:scale-95 sm:opacity-0";
  return createPortal(
    <SheetCloseContext.Provider value={close}>
      <div data-kb-lift className={`fixed inset-0 ${z} flex items-end justify-center text-left sm:items-center`}>
        <button
          type="button"
          data-press="none"
          tabIndex={-1}
          aria-label={t("common.close")}
          onClick={close}
          className={`sheet-scrim absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${scrimClassName} ${
            visible ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          ref={panel}
          data-kb-fit
          role="dialog"
          aria-modal="true"
          aria-label={label}
          aria-labelledby={label ? undefined : labelledBy}
          tabIndex={-1}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, true)}
          className={`sheet-glass relative z-10 flex w-full flex-col overscroll-contain rounded-t-3xl outline-none transition-[translate,scale,opacity] duration-300 ease-[cubic-bezier(.32,.72,0,1)] motion-reduce:transition-none sm:rounded-3xl ${padBottom} ${className} ${state}`}
        >
          <div data-sheet-drag aria-hidden="true" className="flex shrink-0 justify-center pt-2 pb-1 sm:hidden">
            <span className="h-1 w-9 rounded-full bg-line" />
          </div>
          {typeof children === "function" ? children(close) : children}
        </div>
      </div>
    </SheetCloseContext.Provider>,
    document.body,
  );
}
