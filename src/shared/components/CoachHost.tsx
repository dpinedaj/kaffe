import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { useCoachChat } from "../hooks/useCoachChat";
import { useCoachTransport } from "../hooks/useCoachTransport";
import type { CoachArea, CoachAttachment, CoachMessage } from "../lib/ai/chatStore";
import type { CoachAreaConfig, CoachSkill } from "../lib/ai/skills/types";
import { AttachMenu, type AttachItem } from "./AttachMenu";
import { ChatList } from "./ChatList";
import { CoachThread } from "./CoachThread";
import { LuciFigure } from "./luci/LuciFigure";

/** A chat the shell asks the coach to open: seeded with attachments (and a thread, from Live). */
export interface CoachRequest {
  key: string;
  attachments: CoachAttachment[];
  messages?: CoachMessage[];
}

/**
 * The coach, behind the corner button: a bottom sheet on phones, a right-hand panel from 768 px, and a full-screen
 * view (chat list, filter, attach, thread) via Expand. It knows nothing about brewing or roasting: the shell injects
 * the areas' configs, attach items, cards and example prompts.
 */
export default function CoachHost({
  area,
  configs,
  startAttachments,
  request,
  attachItems,
  examples,
  renderExtras,
  onClose,
}: {
  /** The section the user is in: where a new chat belongs. */
  area: CoachArea;
  configs: Record<CoachArea, CoachAreaConfig>;
  /** The current screen's context, attached to the chat the button starts. */
  startAttachments: CoachAttachment[];
  request: CoachRequest | null;
  attachItems: AttachItem[];
  examples: MessageKey[];
  renderExtras: (message: CoachMessage, skill: CoachSkill | null, area: CoachArea) => ReactNode;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const conn = useCoachTransport();
  const chat = useCoachChat(conn.transport, "all", { autoSelect: false, newArea: area });
  const [full, setFull] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const started = useRef(false);

  // Open with a fresh chat: the button's screen context, or what an "Ask the coach" button handed over.
  useEffect(() => {
    if (!chat.ready || started.current) return;
    started.current = true;
    void chat.create(request ? request.attachments : startAttachments, request?.messages);
  }, [chat.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  async function close() {
    if (chat.active && chat.active.messages.length === 0) await chat.discardEmpty(chat.active.id);
    onClose();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (full) setFull(false);
      else void close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const chatArea: CoachArea = chat.active?.area ?? area;
  const thread = (
    <CoachThread
      conn={conn}
      chat={chat}
      area={chatArea}
      configs={configs}
      examples={examples}
      compact={!full}
      emptyText={chatArea === "brew" ? t("coach.empty.brew") : t("coach.empty.coach")}
      renderExtras={renderExtras}
      connectionSlot={slot}
      attachControl={<AttachMenu items={attachItems} onAttach={(a) => void chat.addAttachment(a)} />}
    />
  );
  const header = (
    <div className="flex items-center gap-2 border-b border-line px-4 py-3">
      <LuciFigure pose={chat.busyId ? "think" : "front"} avatar className="h-8 w-8 shrink-0 rounded-full bg-card2" />
      <h2 className="shrink-0 text-[15px] font-semibold text-fg">
        {full ? (
          <>
            <span className="sm:hidden">{t("coach.short")}</span>
            <span className="hidden sm:inline">{t("coach.title")}</span>
          </>
        ) : (
          t("coach.short")
        )}
      </h2>
      <span className="min-w-0 flex-1" />
      <span ref={setSlot} className="min-w-0 shrink" />
      <button
        type="button"
        className={`shrink-0 whitespace-nowrap rounded-lg bg-card2 px-2.5 py-1.5 text-[12px] font-semibold text-fg ${full ? "md:hidden" : ""}`}
        aria-expanded={listOpen}
        onClick={() => setListOpen(!listOpen)}
      >
        {t("coach.chatsToggle", { n: chat.chats.length })}
      </button>
      <button
        type="button"
        aria-label={full ? t("coach.collapse") : t("coach.expand")}
        title={full ? t("coach.collapse") : t("coach.expand")}
        className="shrink-0 whitespace-nowrap rounded-lg bg-card2 px-2.5 py-1.5 text-[12px] font-semibold text-fg"
        onClick={() => setFull(!full)}
      >
        <span aria-hidden>{full ? "⤡" : "⤢"}</span>
      </button>
      <button type="button" aria-label={t("coach.close")} className="rounded-lg px-2.5 py-1.5 text-[16px] text-muted hover:text-fg" onClick={() => void close()}>
        ×
      </button>
    </div>
  );
  const list = <ChatList chat={chat} onPicked={() => setListOpen(false)} />;

  if (full) {
    return (
      <div className="fixed inset-0 z-40 overflow-y-auto bg-ink" role="dialog" aria-modal="true" aria-label={t("coach.title")}>
        {header}
        <div className="mx-auto w-full max-w-5xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 md:grid md:grid-cols-[240px_1fr] md:gap-4">
          <aside className="mb-3 md:mb-0">
            <div className={`${listOpen ? "block" : "hidden"} md:block`}>{list}</div>
          </aside>
          <div className="min-w-0">{thread}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t("coach.title")}>
      <button type="button" data-press="none" aria-label={t("coach.close")} className="sheet-scrim absolute inset-0 bg-black/50" onClick={() => void close()} />
      <div data-kb-fit className="sheet-layer absolute inset-x-0 bottom-[var(--kb,0px)] flex max-h-[88dvh] flex-col rounded-t-3xl bg-card shadow-2xl ring-1 ring-line md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[420px] md:rounded-none">
        {header}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {listOpen && list}
          {/* Stays mounted behind the list so the connection chip and a reply in flight survive. */}
          <div className={listOpen ? "hidden" : undefined}>{thread}</div>
        </div>
      </div>
    </div>
  );
}
