import { useMemo, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { Sheet } from "../../shared/components/Sheet";
import { hasCurve, type SavedProfile } from "../../shared/lib/storage";

const SEARCH_AFTER = 8;

/** A tap row (current profile + chevron) that opens a sheet list; replaces a native select on phones. */
export function ProfilePicker({
  label,
  value,
  noneId,
  noneLabel,
  extra,
  library,
  disabled,
  onPick,
}: {
  label: string;
  value: string;
  noneId: string;
  noneLabel: string;
  /** An extra first choice after "none" (the unsaved Plan profile). */
  extra?: { id: string; label: string };
  library: SavedProfile[];
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const sorted = useMemo(
    () => library.filter(hasCurve).sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.createdAt.localeCompare(a.createdAt)),
    [library],
  );
  const shown = q.trim()
    ? sorted.filter((p) => `${p.curveName} ${p.name}`.toLowerCase().includes(q.trim().toLowerCase()))
    : sorted;
  const date = (p: SavedProfile) =>
    new Date(p.roastedOn ? `${p.roastedOn}T12:00:00` : p.createdAt).toLocaleDateString(locale === "es" ? "es" : "en");
  const current =
    value === noneId ? noneLabel : value === extra?.id ? extra.label : (library.find((p) => p.id === value)?.curveName ?? noneLabel);

  const row = (id: string, name: string, sub?: string) => (
    <button
      key={id}
      type="button"
      data-testid="profile-option"
      aria-pressed={value === id}
      onClick={() => {
        onPick(id);
        setOpen(false);
        setQ("");
      }}
      className="flex min-h-11 w-full items-center gap-2 rounded-2xl bg-card2 p-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{name}</span>
        {sub && <span className="block truncate text-[12px] text-muted">{sub}</span>}
      </span>
      {value === id && <span className="text-accent-ink" aria-hidden="true">✓</span>}
    </button>
  );

  return (
    <div className="text-[13px] text-muted">
      {label}
      <button
        type="button"
        data-testid="profile-picker"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg bg-card2 px-3 text-left text-[15px] text-fg disabled:opacity-60"
      >
        <span className="min-w-0 flex-1 truncate">{current}</span>
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 3 5 5-5 5" />
        </svg>
      </button>
      {open && (
        <Sheet onClose={() => setOpen(false)} label={label}>
          <div className="flex max-h-[88vh] flex-col gap-2 p-4">
            <h2 className="text-[17px] font-semibold text-fg">{label}</h2>
            {library.length > SEARCH_AFTER && (
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("library.search")}
                aria-label={t("library.search")}
                className="min-h-11 rounded-lg bg-card2 px-3 text-[15px] text-fg outline-none"
              />
            )}
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
              {!q.trim() && row(noneId, noneLabel)}
              {!q.trim() && extra && row(extra.id, extra.label)}
              {shown.map((p) => row(p.id, `${p.favorite ? "★ " : ""}${p.curveName || p.name}`, `${p.name} · ${date(p)}`))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
