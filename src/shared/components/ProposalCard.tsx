import type { ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import type { CoachSource } from "../lib/ai/skills/types";

export interface CardReason {
  key: MessageKey;
  vars?: Record<string, string | number>;
}

/** A coach proposal as a card: title, the values, a check badge with reasons, sources, then the actions. */
export function ProposalCard({
  title,
  rows,
  status,
  reasons = [],
  sources = [],
  note,
  children,
}: {
  title: string;
  rows: [string, string][];
  status?: "ok" | "warn";
  reasons?: CardReason[];
  sources?: CoachSource[];
  note?: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="surface mt-2 rounded-xl bg-card p-3 ring-1 ring-line">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13px] font-semibold text-fg">{title}</div>
        {status && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${status === "ok" ? "bg-card2 text-green" : "bg-card2 text-orange"}`}
            role="status"
          >
            {status === "ok" ? `✅ ${t("coach.check.ok")}` : `⚠️ ${t("coach.check.warn")}`}
          </span>
        )}
      </div>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[12px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="text-label">{v}</dd>
          </div>
        ))}
      </dl>
      {reasons.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[12px] text-orange">
          {reasons.map((r, i) => (
            <li key={i}>{t(r.key, r.vars)}</li>
          ))}
        </ul>
      )}
      {sources.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-[12px]">
          {sources.map((s) => (
            <li key={s.url} className="truncate">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-ink underline">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-1 text-[11px] text-muted">{note}</p>}
      {children}
    </div>
  );
}

export const cardButton = "mt-2 rounded-lg bg-accent px-3 py-2 text-[13px] font-semibold text-on-accent disabled:opacity-40";
