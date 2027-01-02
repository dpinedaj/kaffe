import { useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { CoachArea, CoachChat } from "../lib/ai/chatStore";
import type { useCoachChat } from "../hooks/useCoachChat";

type Filter = "all" | CoachArea;

/** The chats of every area: filter All / Brew / Roast, area badge, new, rename, delete and delete all. */
export function ChatList({ chat, onPicked }: { chat: ReturnType<typeof useCoachChat>; onPicked?: () => void }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<Filter>("all");
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  const shown = chat.chats.filter((c) => filter === "all" || (c.area ?? "roast") === filter);
  const title = (c: CoachChat) => c.title || t("coach.untitled");
  const filters: [Filter, string][] = [
    ["all", t("coach.filter.all")],
    ["brew", t("coach.area.brew")],
    ["roast", t("coach.area.roast")],
  ];

  return (
    <div className="space-y-1">
      <button
        type="button"
        className="mb-2 w-full rounded-lg bg-accent px-3 py-2 text-[13px] font-semibold text-on-accent"
        onClick={() => {
          void chat.create();
          onPicked?.();
        }}
      >
        {t("coach.newChat")}
      </button>
      <div className="mb-2 flex gap-1" role="group" aria-label={t("coach.filter.label")}>
        {filters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold ${filter === id ? "bg-card2 text-fg" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.map((c) => (
        <div key={c.id} className={`rounded-lg px-2 py-1.5 ${c.id === chat.activeId ? "bg-card2" : "bg-card"}`}>
          {renaming?.id === c.id ? (
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                void chat.rename(c.id, renaming.draft);
                setRenaming(null);
              }}
            >
              <input
                autoFocus
                aria-label={t("coach.renameLabel")}
                value={renaming.draft}
                onChange={(e) => setRenaming({ id: c.id, draft: e.target.value })}
                onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                className="min-w-0 flex-1 rounded bg-ink px-2 py-1 text-[13px] text-fg outline-none"
              />
              <button type="submit" className="text-[12px] text-accent-ink">
                {t("common.save")}
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                className="block w-full truncate text-left text-[13px] text-fg"
                onClick={() => {
                  chat.setActiveId(c.id);
                  onPicked?.();
                }}
              >
                {title(c)}
              </button>
              <div className="mt-0.5 flex items-center gap-3 text-[11px] text-muted">
                <span className="rounded bg-ink px-1.5 py-0.5 uppercase tracking-wide">
                  {(c.area ?? "roast") === "brew" ? t("coach.area.brew") : t("coach.area.roast")}
                </span>
                <span>{new Date(c.updatedAt).toLocaleDateString()}</span>
                <button type="button" className="hover:text-fg" onClick={() => setRenaming({ id: c.id, draft: c.title || title(c) })}>
                  {t("common.rename")}
                </button>
                <button
                  type="button"
                  className="text-red"
                  onClick={() => window.confirm(t("coach.deleteConfirm")) && void chat.remove(c.id)}
                >
                  {t("common.delete")}
                </button>
              </div>
            </>
          )}
        </div>
      ))}
      {chat.chats.length > 0 && (
        <button
          type="button"
          className="mt-2 text-[12px] text-red"
          onClick={() => {
            // The ones counted in the question: another tab may save more while it is open.
            const ids = chat.chats.map((c) => c.id);
            if (window.confirm(t("coach.deleteAllConfirm", { n: ids.length }))) void chat.removeAll(ids);
          }}
        >
          {t("coach.deleteAll")}
        </button>
      )}
    </div>
  );
}
