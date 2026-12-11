import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { splitGlossary, type GlossaryId } from "../lib/glossary";

const NONE: ReadonlySet<GlossaryId> = new Set();

/**
 * Step text where the glossary terms in `terms` (the first mention in the recipe) are underlined buttons.
 * Tap, hover or focus one to read a one-line explanation.
 */
export function GlossText({ text, terms = NONE }: { text: string; terms?: ReadonlySet<GlossaryId> }) {
  const { locale } = useI18n();
  if (terms.size === 0) return <>{text}</>;
  return (
    <>
      {splitGlossary(text, locale, terms).map((part, i) =>
        typeof part === "string" ? <span key={i}>{part}</span> : <GlossTerm key={i} id={part.id} text={part.text} />,
      )}
    </>
  );
}

function GlossTerm({ id, text }: { id: GlossaryId; text: string }) {
  const { t } = useI18n();
  const tipId = useId();
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const open = pinned || hover || focus;
  const tip = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ dx: number; above: boolean }>({ dx: 0, above: false });
  // Opened next to a word near the edge, the tip would run off the screen (or out of the scrolling step list): shift
  // it back inside, and open it above the word when there is no room below.
  useLayoutEffect(() => {
    if (!open || !tip.current) {
      setPlace({ dx: 0, above: false });
      return;
    }
    setPlace(fitTip(tip.current, { dx: 0, above: false }));
  }, [open]);
  return (
    <span className="relative inline" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        aria-describedby={tipId}
        aria-expanded={open}
        className="cursor-help underline decoration-dotted decoration-blue underline-offset-2"
        onClick={(e) => {
          e.stopPropagation();
          setPinned((p) => !p);
        }}
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          setPinned(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setPinned(false);
            setHover(false);
            e.stopPropagation();
          }
        }}
      >
        {text}
      </button>
      {/* Always in the DOM so screen readers get the description; only drawn while open. */}
      <span
        id={tipId}
        role="tooltip"
        ref={tip}
        style={open ? ({ transform: place.dx ? `translateX(${place.dx}px)` : undefined } satisfies CSSProperties) : undefined}
        className={
          open
            ? `absolute left-0 ${place.above ? "bottom-full mb-1" : "top-full mt-1"} z-30 block w-56 max-w-[calc(100vw-1rem)] rounded-lg bg-card2 p-2 text-[12px] leading-snug text-white shadow-lg ring-1 ring-line`
            : "sr-only"
        }
      >
        {t(`glossary.${id}` as MessageKey)}
      </span>
    </span>
  );
}

const MARGIN = 8;

/** The visible box the tip must stay inside: the window, narrowed by every ancestor that clips its overflow. */
function visibleBox(el: HTMLElement): { left: number; right: number; top: number; bottom: number } {
  const box = { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
  for (let p = el.parentElement; p; p = p.parentElement) {
    const st = getComputedStyle(p);
    if (st.overflowX === "visible" && st.overflowY === "visible") continue;
    const r = p.getBoundingClientRect();
    box.left = Math.max(box.left, r.left);
    box.right = Math.min(box.right, r.right);
    box.top = Math.max(box.top, r.top);
    box.bottom = Math.min(box.bottom, r.bottom);
  }
  return box;
}

/** Where the tip fits, given where it is drawn now with `current`: a horizontal shift and whether to open upwards. */
function fitTip(el: HTMLElement, current: { dx: number; above: boolean }): { dx: number; above: boolean } {
  const r = el.getBoundingClientRect();
  const box = visibleBox(el);
  const left = r.left - current.dx;
  const right = left + r.width;
  let dx = 0;
  if (right > box.right - MARGIN) dx = box.right - MARGIN - right;
  if (left + dx < box.left + MARGIN) dx = box.left + MARGIN - left;
  const anchor = el.parentElement?.getBoundingClientRect();
  const roomBelow = anchor ? box.bottom - anchor.bottom : Infinity;
  const roomAbove = anchor ? anchor.top - box.top : 0;
  const above = roomBelow < r.height + MARGIN && roomAbove > roomBelow;
  return { dx: Math.round(dx), above };
}
