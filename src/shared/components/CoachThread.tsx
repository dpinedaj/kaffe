import { useEffect, useRef, useState, type ReactNode } from "react";
import { LuciFigure } from "./luci/LuciFigure";
import { Short } from "./Short";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { saveByok } from "../lib/ai/byok";
import { chatStoreIsMemoryOnly, type CoachArea, type CoachMessage } from "../lib/ai/chatStore";
import type { CoachTransportState } from "../lib/ai/coachTypes";
import type { useCoachChat } from "../hooks/useCoachChat";
import { composeSystem } from "../lib/ai/skills/contract";
import { stripBlocks } from "../lib/ai/skills/blocks";
import { routeFromReply } from "../lib/ai/skills/repair";
import type { CoachAreaConfig, CoachSkill } from "../lib/ai/skills/types";
import { CoachMarkdown } from "./CoachMarkdown";
import { ByokSetup, ConnectionChip, NoAiCard } from "./CoachConnection";
import { SkillExport } from "./SkillExport";

/** Attachment kinds that belong to Brew; every other kind is a Roast snapshot. */
const BREW_KINDS = new Set(["brew"]);

/**
 * One chat: model connection, attachment chips, messages, composer and the "use your own agent" path.
 * It knows nothing about roasting or brewing: the shell passes each area's config (intro, skills, validators),
 * an attach control, example prompts, and what to show under a reply (proposal cards).
 * There is no skill picker: the system prompt offers every skill of the chat's area (and of the other area when
 * the chat has attachments from it) and the model decides; the skill used is read back from the reply's block.
 */
export function CoachThread({
  conn,
  chat,
  area,
  configs,
  examples = [],
  compact = false,
  emptyText,
  attachControl,
  connectionSlot,
  renderExtras,
}: {
  conn: CoachTransportState;
  chat: ReturnType<typeof useCoachChat>;
  /** The area of the open chat. */
  area: CoachArea;
  configs: Record<CoachArea, CoachAreaConfig>;
  /** Example prompts for the current screen: tapping one fills the composer. */
  examples?: MessageKey[];
  /** Sheet layout: the panel scrolls, so the message list has no height cap of its own. */
  compact?: boolean;
  emptyText: string;
  /** The "+" button in the composer (the shell's attach menu). */
  attachControl?: ReactNode;
  /** Where the connection chip goes (the panel header); without one it sits above the messages. */
  connectionSlot?: HTMLElement | null;
  /** Extra content under an assistant message (proposal cards). */
  renderExtras?: (message: CoachMessage, skill: CoachSkill | null, area: CoachArea) => ReactNode;
}) {
  const { t, locale } = useI18n();
  const { active, busyId } = chat;
  const [draft, setDraft] = useState("");
  const [pendingWeb, setPendingWeb] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = active?.messages.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [count, busyId]);

  const own = configs[area];
  const otherArea: CoachArea = area === "brew" ? "roast" : "brew";
  const other = configs[otherArea];
  const hasOtherAttachment = (active?.attachments ?? []).some((a) => BREW_KINDS.has(a.kind) !== (otherArea === "roast"));
  const offered = hasOtherAttachment ? [...own.skills, ...other.skills.filter((s) => !own.skills.some((o) => o.id === s.id))] : own.skills;
  const everySkill = [...configs.brew.skills, ...configs.roast.skills.filter((s) => !configs.brew.skills.some((o) => o.id === s.id))];
  const system = composeSystem({ base: hasOtherAttachment ? `${own.base}\n${other.base}` : own.base, locale, skills: offered });
  // Replies are read against the skills this chat was offered only, so a brew check never routes as a roast one.
  const inScope = hasOtherAttachment ? [own, other] : [own];
  const route = (text: string, web = false) =>
    routeFromReply(text, {
      skills: offered,
      requireSources: web,
      countValid: (x, opts) => inScope.reduce((n, c) => n + c.countValid(x, opts), 0),
      explain: (x, opts) => inScope.flatMap((c) => c.explain?.(x, opts) ?? []),
    });

  const webOn = active ? active.webSearch === true : pendingWeb;
  // A switch flipped before the chat existed moves onto the chat once it does.
  useEffect(() => {
    if (active && pendingWeb) {
      if (active.webSearch === undefined) chat.setWebSearch(true);
      setPendingWeb(false);
    }
  }, [active, pendingWeb]); // eslint-disable-line react-hooks/exhaustive-deps

  const busy = busyId !== null;
  const chip = (
    <ConnectionChip
      conn={conn}
      buildPrompt={() => chat.agentPrompt(draft, system)}
      onApplyReply={(text) => {
        void chat.pasteReply(text, draft, route(text).skill?.id);
        setDraft("");
      }}
      agentExtra={<SkillExport configs={[configs.brew, configs.roast]} />}
    />
  );

  function ask(text: string, display?: string) {
    if (!text || busy || !conn.transport) return;
    const web = conn.webSearch && webOn;
    void chat.send(text, { system, webSearch: web, route: (x) => route(x, web), display });
  }

  function submit() {
    const text = draft.trim();
    if (!text || busy || !conn.transport) return;
    setDraft("");
    ask(text);
  }

  return (
    <section className="flex min-w-0 flex-col">
      {chatStoreIsMemoryOnly() && <div className="mb-2 rounded-lg bg-card px-3 py-2 text-[12px] text-orange"><Short text={t("coach.memoryOnly")} /></div>}
      {chip && (connectionSlot ? createPortal(chip, connectionSlot) : <div className="mb-2 flex justify-end">{chip}</div>)}

      {conn.setup ? (
        <ByokSetup
          initial={conn.byok}
          preset={conn.setupPreset}
          footerClassName={compact ? "bg-card" : "bg-ink"}
          onSave={(cfg) => {
            saveByok(cfg);
            conn.setByok(cfg);
            conn.setEditing(false);
            conn.setSetupPreset(null);
          }}
          onCancel={() => {
            conn.setEditing(false);
            conn.setSetupPreset(null);
          }}
        />
      ) : (
        <>
          <div className={`mb-3 space-y-2 ${compact ? "min-h-[22dvh]" : "min-h-[40dvh] md:max-h-[55dvh] md:overflow-y-auto"}`}>
            {(!active || active.messages.length === 0) && (
              <div>
                <div className="flex items-end gap-3">
                  <LuciFigure pose="sitting" className="h-16 w-16 shrink-0" />
                  <div className="min-w-0 text-[13px] text-muted"><Short text={emptyText} max={80} /></div>
                </div>
                {!conn.transport && (
                  <NoAiCard
                    conn={conn}
                    buildPrompt={() => chat.agentPrompt(draft, system)}
                    onApplyReply={(text) => {
                      void chat.pasteReply(text, draft, route(text).skill?.id);
                      setDraft("");
                    }}
                  />
                )}
                {examples.length > 0 && (
                  <div className="mt-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted">{t("coach.examples")}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {examples.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setDraft(t(k))}
                          className="rounded-full bg-card2 px-3 py-1 text-left text-[12px] text-label hover:text-fg"
                        >
                          {t(k)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {active?.messages.map((m, i) => {
              const skill = everySkill.find((s) => s.id === m.skill) ?? null;
              return m.role === "user" ? (
                <div key={i} className="rounded-xl bg-card2 px-3 py-2 text-[13px] text-fg">
                  <div className="mb-1.5 text-[11px] uppercase tracking-wide text-muted">{t("coach.you")}</div>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
              ) : (
                <div key={i} className="rounded-xl bg-ink px-3 py-2 text-[13px] text-label">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted">
                    <LuciFigure pose="front" avatar className="h-5 w-5 rounded-full bg-card2" />
                    {t("coach.coach")}
                  </div>
                  {stripBlocks(m.content) && <CoachMarkdown text={stripBlocks(m.content)} />}
                  {skill && <div className="mt-2 text-[11px] uppercase tracking-wide text-muted">{t(skill.titleKey)}</div>}
                  {renderExtras?.(m, skill, area)}
                  {m.noAction && <p className="mt-2 text-[11px] text-muted">{t("coach.noAction")}</p>}
                  {/* Models sometimes give a recipe or roast as prose only: one tap asks for the card. */}
                  {i === active.messages.length - 1 && !skill && !m.noAction && conn.transport && !busy && looksLikeProposal(m.content) && (
                    <div className="mt-2">
                      <button
                        type="button"
                        className="rounded-full bg-card2 px-3 py-1 text-left text-[12px] text-label ring-1 ring-accent/40 hover:text-fg"
                        onClick={() => ask(`${t("coach.makeCardAsk")}\n\n---\n${stripBlocks(m.content).slice(0, 4000)}`, `✨ ${t("coach.makeCard")}`)}
                      >
                        ✨ {t("coach.makeCard")}
                      </button>
                    </div>
                  )}
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-2 text-[12px]">
                      <div className="text-[11px] uppercase tracking-wide text-muted">{t("coach.sources")}</div>
                      <ul className="mt-0.5 space-y-0.5">
                        {m.sources.map((src) => (
                          <li key={src.url} className="truncate">
                            <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-accent-ink underline">
                              {src.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
            {busyId && busyId === chat.activeId && <p className="text-[13px] text-muted">{t("coach.asking")}</p>}
            <div ref={end} />
          </div>
          {chat.lost !== null && (
            <div role="alert" className="mb-2 rounded-lg bg-card2 px-3 py-2 text-[13px] text-orange">
              <p>{t(chat.lost ? "coach.chatGoneCopy" : "coach.chatGone")}</p>
              {chat.lost && (
                <textarea
                  readOnly
                  aria-label={t("coach.unsavedLabel")}
                  value={chat.lost}
                  rows={4}
                  className="mt-1.5 w-full rounded bg-ink px-2 py-1 text-fg outline-none"
                />
              )}
              <button type="button" className="min-h-6 text-[12px] font-semibold text-accent-ink" onClick={chat.dismissLost}>
                {t("coach.dismiss")}
              </button>
            </div>
          )}
          {chat.error && <p className="mb-2 text-[13px] text-orange">{chat.error}</p>}
          {busy && busyId !== chat.activeId && <p className="mb-2 text-[12px] text-muted">{t("coach.busyOther")}</p>}
          {/* The composer stays pinned to the bottom of the panel while the thread scrolls. */}
          <div className={`sticky bottom-0 z-10 -mx-4 px-4 pb-1 pt-2 ${compact ? "bg-card" : "bg-ink"}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {(active?.attachments.length ?? 0) > 0 && (
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                {active?.attachments.map((a, i) => (
                  <span key={`${a.kind}-${i}`} className="flex items-center gap-1 rounded-full bg-card2 py-1 pl-2.5 pr-1 text-[12px] text-label">
                    {a.label}
                    <button
                      type="button"
                      aria-label={t("coach.attachRemove", { label: a.label })}
                      className="inline-flex h-6 min-w-6 items-center justify-center rounded-full text-muted hover:text-fg"
                      onClick={() => chat.removeAttachment(i)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-end gap-1 rounded-xl bg-card2 p-1.5">
              {attachControl}
              <textarea
                aria-label={t("coach.messageLabel")}
                value={draft}
                rows={2}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit();
                  }
                }}
                disabled={!conn.transport}
                placeholder={
                  active?.attachments.length
                    ? t(area === "brew" ? "coach.placeholder.brew" : "coach.placeholder")
                    : t(area === "brew" ? "coach.placeholderChat.brew" : "coach.placeholderChat")
                }
                className="min-w-0 flex-1 resize-none bg-transparent px-1 py-1.5 text-[13px] text-fg outline-none placeholder:text-muted"
              />
              {conn.webSearch && (
                <button
                  type="button"
                  aria-pressed={webOn}
                  aria-label={t("coach.webSearch")}
                  title={`${t("coach.webSearch")}. ${t("coach.webSearchHelp")}`}
                  onClick={() => (active ? chat.setWebSearch(!webOn) : setPendingWeb(!webOn))}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${webOn ? "bg-accent text-on-accent" : "text-label hover:text-fg"}`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
                  </svg>
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !conn.transport || !draft.trim()}
                className="shrink-0 rounded-lg bg-accent px-3 py-2 text-[13px] font-semibold text-on-accent disabled:opacity-40"
              >
                {busy ? t("coach.asking") : t("coach.ask")}
              </button>
            </div>
          </form>
          <p className="mt-2 text-[11px] text-muted">{t("coach.sendNote")}</p>
          </div>
        </>
      )}
    </section>
  );
}

/** Prose that reads like a recipe or roast (several amounts, temperatures or ratios), so offering a card makes sense. */
export function looksLikeProposal(text: string): boolean {
  return (text.match(/\d+(?:[.,]\d+)?\s?(?:g|°C|°F|m)\b|1:\d+/g) ?? []).length >= 3;
}
