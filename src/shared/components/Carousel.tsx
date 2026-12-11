import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { prefersReducedMotion, smoothBehavior } from "../lib/motion";

/**
 * A snap-scrolling row with edge fades where more is hidden, a round › button, an optional one-time peek, and the
 * selected item kept in view. Mark the selected child with `data-on`. From `sm` up it becomes a grid (`gridClass`).
 */
export function Carousel({
  children,
  selected,
  peekKey,
  gridClass = "sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0",
  arrowClass = "flex sm:hidden",
  inert,
  reserve,
  label,
  className = "",
}: {
  children: ReactNode;
  /** Changes when the selection changes: the row scrolls the `[data-on]` child into view. */
  selected?: string;
  /** localStorage key: the first visit plays a small peek (skipped under reduced motion). */
  peekKey?: string;
  gridClass?: string;
  /** aria-label for the › button. */
  label: string;
  className?: string;
  /** Visibility classes of the › button. */
  arrowClass?: string;
  inert?: boolean;
  /** Keep the › button clear of the items: the row ends before it. */
  reserve?: boolean;
}) {
  const { t } = useI18n();
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  // Keep the selected item in view. Scrolls the row only: scrollIntoView would also jump the page.
  useEffect(() => {
    const el = row.current;
    const tile = el?.querySelector<HTMLElement>("[data-on]");
    if (!el || !tile || el.scrollWidth <= el.clientWidth) return;
    const left = tile.offsetLeft - (el.clientWidth - tile.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, left) });
  }, [selected]);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () =>
      setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el || !peekKey || prefersReducedMotion() || el.scrollWidth <= el.clientWidth) return;
    try {
      if (localStorage.getItem(peekKey)) return;
      localStorage.setItem(peekKey, "1");
    } catch {
      return;
    }
    const start = el.scrollLeft;
    const out = window.setTimeout(() => {
      el.style.scrollSnapType = "none";
      el.scrollTo({ left: start + 40, behavior: "smooth" });
    }, 700);
    const back = window.setTimeout(() => el.scrollTo({ left: start, behavior: "smooth" }), 1300);
    const done = window.setTimeout(() => (el.style.scrollSnapType = ""), 1900);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(back);
      window.clearTimeout(done);
      el.style.scrollSnapType = "";
    };
  }, [peekKey]);

  const fade = `linear-gradient(to right, ${edges.left ? "transparent 0, #000 24px" : "#000 0"}, ${
    edges.right ? "#000 calc(100% - 32px), transparent 100%" : "#000 100%"
  })`;

  return (
    <div className={`relative ${reserve ? "pr-12" : ""} ${className}`} inert={inert}>
      <div
        ref={row}
        style={edges.left || edges.right ? { maskImage: fade, WebkitMaskImage: fade } : undefined}
        className={`relative -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 ${gridClass}`}
      >
        {children}
      </div>
      {edges.right && (
        <button
          type="button"
          onClick={() => row.current?.scrollBy({ left: Math.round(row.current.clientWidth * 0.8), behavior: smoothBehavior() })}
          aria-label={label || t("common.close")}
          className={`absolute top-1/2 ${reserve ? "right-1" : "-right-2"} h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card2 text-white shadow-lg ring-1 ring-line ${arrowClass}`}
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </button>
      )}
    </div>
  );
}
