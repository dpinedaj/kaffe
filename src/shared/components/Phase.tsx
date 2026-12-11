import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLearningMode } from "../hooks/useLearningMode";
import { smoothBehavior } from "../lib/motion";
import { Info } from "./Info";

/**
 * One step of an accordion ("checkout") form: a header row with the title, a one-line summary and a chevron, and a
 * body that animates open. The body stays mounted but inert while closed, so inputs keep their state and refs.
 */
export function Phase({
  title,
  summary,
  open,
  onToggle,
  needs,
  explain,
  actions,
  footer,
  level = 3,
  className = "",
  fixed = false,
  inlineInfo = false,
  children,
}: {
  title: string;
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** Screen-reader text for the "something required is missing" dot; leave out when nothing is missing. */
  needs?: string;
  /** Explanation: an (i) at the top of the open body, or inline there in Learning mode. Never on the collapsed row. */
  explain?: { title: string; body: ReactNode };
  /** Controls beside the header (outside the toggle button; at the end of the title row when fixed). */
  actions?: ReactNode;
  /** Pinned at the bottom of the body, e.g. a Next button. */
  footer?: ReactNode;
  level?: 2 | 3 | 4;
  className?: string;
  /** Wide screens: always open, a static title (no chevron, summary or toggle), laid out like a Studio section. */
  fixed?: boolean;
  /** Collapsible mode: the (i) sits in the title row instead of a row of its own inside the body. */
  inlineInfo?: boolean;
  children: ReactNode;
}) {
  const [learning] = useLearningMode();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // Clip while the height animates; once settled let popovers (Info) spill out of the body.
  const [settled, setSettled] = useState(open);
  useEffect(() => {
    if (!open) {
      setSettled(false);
      return;
    }
    const tid = window.setTimeout(() => setSettled(true), 220);
    return () => window.clearTimeout(tid);
  }, [open]);
  const Heading = `h${level}` as "h3";

  // After opening, bring the header into view if it ended up under the top bar or off the screen.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!open) return;
    const el = root.current;
    if (!el) return;
    const id = window.setTimeout(() => {
      const r = el.getBoundingClientRect();
      if (r.top < 64 || r.top > window.innerHeight - 120) el.scrollIntoView({ behavior: smoothBehavior(), block: "start" });
    }, 260);
    return () => window.clearTimeout(id);
  }, [open]);

  if (fixed) {
    return (
      <section ref={root} aria-labelledby={`${id}-head`} className={className}>
        <div className="mb-2 flex items-center gap-1.5 px-1">
          <Heading id={`${id}-head`} className="text-[13px] font-semibold tracking-wide text-muted uppercase">
            {title}
          </Heading>
          {needs && (
            <>
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-orange" />
              <span className="sr-only">{needs}</span>
            </>
          )}
          {explain &&
            (learning ? null : (
              <Info title={explain.title} align="start">
                {explain.body}
              </Info>
            ))}
          {actions && <div className="ml-auto">{actions}</div>}
        </div>
        {explain && learning && <div className="mb-3 px-1 text-[12px] leading-relaxed text-muted">{explain.body}</div>}
        {children}
      </section>
    );
  }

  return (
    <div ref={root} className={`scroll-mt-20 rounded-2xl bg-card ${className}`}>
      <div className="flex items-center gap-1 pr-3">
        <Heading className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            id={`${id}-head`}
            onClick={onToggle}
            className="flex min-h-11 w-full items-center gap-2 py-2 pr-1 pl-4 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold text-white">
                {title}
                {needs && (
                  <>
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-orange" />
                    <span className="sr-only">{needs}</span>
                  </>
                )}
              </span>
              {summary != null && summary !== "" && (
                <span className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{summary}</span>
              )}
            </span>
            <svg
              viewBox="0 0 16 16"
              className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 3 5 5-5 5" />
            </svg>
          </button>
        </Heading>
        {inlineInfo && explain && !learning && (
          <Info title={explain.title} align="end">
            {explain.body}
          </Info>
        )}
        {actions}
      </div>
      <div
        className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div
          id={`${id}-body`}
          role="region"
          aria-labelledby={`${id}-head`}
          aria-hidden={!open}
          inert={!open}
          className={`min-h-0 ${settled ? "" : "overflow-hidden"}`}
        >
          <div className="px-4 pb-4">
            {explain &&
              (learning ? (
                <div className="mb-3 text-[12px] leading-relaxed text-muted">{explain.body}</div>
              ) : (
                !inlineInfo && (
                  <div className="mb-1 flex justify-end">
                    <Info title={explain.title} align="end">
                      {explain.body}
                    </Info>
                  </div>
                )
              ))}
            {children}
            {footer && <div className="mt-4 flex justify-end">{footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
