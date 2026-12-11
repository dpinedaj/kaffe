import { useI18n } from "../../i18n/LocaleContext";
import { shortLine } from "../lib/shortText";
import { useLearningMode } from "../hooks/useLearningMode";
import { Info } from "./Info";

/**
 * A line of text kept to its first sentence, with the rest behind an (i). In Learning mode the full text shows.
 * Renders spans only: put it in a div, not a p (the popover is a div).
 */
export function Short({ text, title, max }: { text: string; title?: string; max?: number }) {
  const { t } = useI18n();
  const [learning] = useLearningMode();
  const { short, truncated } = shortLine(text, max);
  if (learning || !truncated) return <span>{learning ? text : short}</span>;
  return (
    <span>
      {short}{" "}
      <Info title={title ?? t("info.more")}>
        <p>{text}</p>
      </Info>
    </span>
  );
}
