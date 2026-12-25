import { useI18n } from "../../i18n/LocaleContext";
import { openScience, type ScienceTarget } from "../lib/science";

/** Small “Why?” that opens How Kaffe works at the section behind a number. */
export function WhyLink({ target, className = "" }: { target: ScienceTarget; className?: string }) {
  const { t } = useI18n();
  return (
    // The ::before widens the tap area to at least 24px without changing layout.
    <button
      type="button"
      onClick={() => openScience(target)}
      className={`relative font-medium text-accent-ink before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${className}`}
    >
      {t("science.why")}
    </button>
  );
}
