import { useId, useState } from "react";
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
        className={
          open
            ? "absolute left-0 top-full z-30 mt-1 block w-56 rounded-lg bg-card2 p-2 text-[12px] leading-snug text-white shadow-lg ring-1 ring-line"
            : "sr-only"
        }
      >
        {t(`glossary.${id}` as MessageKey)}
      </span>
    </span>
  );
}
