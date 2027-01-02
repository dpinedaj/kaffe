import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { useIsWide } from "../hooks/useMediaQuery";
import { Sheet } from "./Sheet";
import { trapFocus } from "../lib/modalFocus";
import { Button } from "./ui";

/**
 * Small (i) button with extra explanation. sm and up: popover anchored under the icon (outside tap or Escape closes).
 * Phones: the same content in a bottom sheet.
 */
export function Info({
  title,
  children,
  align = "start",
  trap = false,
}: {
  title: string;
  children: ReactNode;
  /** Which edge of the icon the popover lines up with. */
  align?: "start" | "end";
  /** Over a modal dialog: the popover takes keyboard focus and keeps it. The phone sheet always does. */
  trap?: boolean;
}) {
  const { t } = useI18n();
  const wide = useIsWide();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const popover = useRef<HTMLDivElement>(null);

  // Inside a dialog, which clips what leaves it: slide the popover sideways until all of it shows, wherever the
  // (i) fell in its line. Before the focus effect, so that taking focus never scrolls the dialog.
  useLayoutEffect(() => {
    if (!open || !wide || !trap) return;
    const fit = () => {
      const el = popover.current;
      if (!el) return;
      el.style.left = el.style.right = "";
      let box = el.parentElement;
      while (box && getComputedStyle(box).overflowX === "visible") box = box.parentElement;
      if (!box) return;
      const left = box.getBoundingClientRect().left + box.clientLeft + 8;
      const right = left + box.clientWidth - 16;
      const r = el.getBoundingClientRect();
      const shift = Math.max(left - r.left, Math.min(0, right - r.right));
      // Moved with `left`, not a transform, so that the dialog has nothing left to scroll to.
      if (!shift) return;
      el.style.left = `${el.offsetLeft + shift}px`;
      el.style.right = "auto";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open, wide, trap]);

  useEffect(() => {
    if (open && wide && trap) return trapFocus(popover.current);
  }, [open, wide, trap]);

  useEffect(() => {
    if (!open || !wide) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capture + stop: Escape closes only this popover, not a dialog behind it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, wide]);

  return (
    <span ref={root} className="relative inline-flex align-middle" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label={t("info.more")}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        // The ::before widens the touch target to ~44px without changing layout.
        className="relative inline-flex h-5 w-5 items-center justify-center rounded-full border border-muted text-[11px] leading-none font-semibold text-muted before:absolute before:-inset-3 before:content-['']"
      >
        i
      </button>
      {open && wide && (
        <div
          ref={popover}
          tabIndex={trap ? -1 : undefined}
          role="dialog"
          aria-labelledby={titleId}
          className={`popover absolute top-full z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-card2 p-3 text-left shadow-2xl ring-1 ring-line outline-none ${
            align === "end" ? "right-0" : "left-0"
          }`}
        >
          <p id={titleId} className="text-[13px] font-semibold text-fg">
            {title}
          </p>
          <div className="mt-1 text-[13px] leading-relaxed text-label">{children}</div>
        </div>
      )}
      {!wide && (
        <Sheet open={open} onClose={() => setOpen(false)} labelledBy={bodyId} className="max-h-[80vh] max-w-md bg-card">
          {(close) => (
            <>
              <div data-sheet-drag className="px-5 pt-3 pb-2">
                <h3 id={bodyId} className="text-[18px] font-semibold text-fg">
                  {title}
                </h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 text-[14px] leading-relaxed text-label">
                {children}
              </div>
              <div className="px-5 pt-2 pb-4">
                <Button variant="secondary" className="w-full" onClick={close}>
                  {t("common.close")}
                </Button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </span>
  );
}
