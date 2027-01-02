import { useCallback, useEffect, useRef, useState } from "react";
import type { CoachReply, CoachTransport } from "../lib/ai/coachTypes";
import { repairPrompt } from "../lib/ai/skills/contract";
import { repairDecision, type ReplyRoute } from "../lib/ai/skills/repair";
import type { CoachSource } from "../lib/ai/skills/types";
import { buildAgentChatPrompt } from "../lib/ai/coachChat";
import {
  changeChat,
  deleteChat,
  deleteChatIfEmpty,
  deleteChats,
  listChats,
  newChat,
  renameChat,
  type CoachArea,
  type CoachAttachment,
  type CoachChat,
  type CoachMessage,
} from "../lib/ai/chatStore";
import { useI18n } from "../../i18n/LocaleContext";

const HISTORY_TURNS = 8;

/** What one send carries: the system prompt (all of the area's skills), the web search switch and how to read a reply. */
export interface SendOptions {
  system: string;
  webSearch?: boolean;
  /** Which skill a reply used and whether its block was readable (the area's validators). */
  route: (reply: string) => ReplyRoute;
  /** What the chat shows as the user's message when it differs from what is sent (a short "Make it a card"). */
  display?: string;
}

const mergeSources = (a: CoachSource[], b: CoachSource[]) => [...a, ...b.filter((s) => !a.some((x) => x.url === s.url))];

/**
 * The Coach tab's chats: the list, the open chat, and sending. Every change is written to the chat store
 * straight away; a reply that arrives while another chat is open still lands in the chat it was asked in.
 */
export function useCoachChat(
  transport: CoachTransport | null,
  /** The area whose chats are listed ("all": every chat, as the Coach tab does) and that new chats belong to. */
  area: CoachArea | "all" = "roast",
  options: { autoSelect?: boolean; /** Area of chats created here (default: `area`, or roast for "all"). */ newArea?: CoachArea } = {},
) {
  const autoSelect = options.autoSelect ?? true;
  const newArea: CoachArea = options.newArea ?? (area === "all" ? "roast" : area);
  const { t } = useI18n();
  const [chats, setChats] = useState<CoachChat[]>([]);
  const [ready, setReady] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Set when a chat turned out to be deleted in another tab; holds what could not be saved ("" for nothing typed). */
  const [lost, setLost] = useState<string | null>(null);
  const chatsRef = useRef<CoachChat[]>([]);
  chatsRef.current = chats;

  const reload = useCallback(async () => {
    const list = await listChats(area === "all" ? undefined : area);
    setChats(list);
    chatsRef.current = list;
    setActiveId((cur) => (cur && list.some((c) => c.id === cur) ? cur : autoSelect ? (list[0]?.id ?? null) : null));
    setReady(true);
  }, [area, autoSelect]);

  useEffect(() => {
    let cancelled = false;
    void listChats(area === "all" ? undefined : area).then((list) => {
      if (cancelled) return;
      setChats(list);
      chatsRef.current = list;
      setActiveId((cur) => cur ?? (autoSelect ? (list[0]?.id ?? null) : null));
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Drop a chat that is no longer stored and say so, keeping `unsaved` on screen. */
  const gone = useCallback((id: string, unsaved = "") => {
    const next = chatsRef.current.filter((c) => c.id !== id);
    chatsRef.current = next;
    setChats(next);
    setActiveId((cur) => (cur === id ? null : cur));
    setLost((cur) => [cur, unsaved].filter(Boolean).join("\n\n"));
  }, []);

  /** Apply a change to one chat as stored, and keep the list sorted newest first. */
  const commit = useCallback(
    async (id: string, change: (c: CoachChat) => CoachChat, unsaved?: string): Promise<CoachChat | undefined> => {
      const saved = await changeChat(id, change, chatsRef.current.find((c) => c.id === id));
      if (!saved) {
        gone(id, unsaved);
        return undefined;
      }
      const next = [saved, ...chatsRef.current.filter((c) => c.id !== id)];
      chatsRef.current = next;
      setChats(next);
      return saved;
    },
    [gone],
  );

  const active = chats.find((c) => c.id === activeId) ?? null;

  const create = useCallback(async (attachments: CoachAttachment[] = [], messages: CoachMessage[] = []) => {
    const chat = await newChat(attachments, messages, newArea);
    const next = [chat, ...chatsRef.current];
    chatsRef.current = next;
    setChats(next);
    setActiveId(chat.id);
    setError(null);
    return chat;
  }, []);

  const rename = useCallback(async (id: string, title: string) => {
    const saved = await renameChat(id, title);
    if (!saved) return gone(id);
    const next = chatsRef.current.map((c) => (c.id === id ? saved : c));
    chatsRef.current = next;
    setChats(next);
  }, [gone]);

  const remove = useCallback(async (id: string) => {
    await deleteChat(id);
    const next = chatsRef.current.filter((c) => c.id !== id);
    chatsRef.current = next;
    setChats(next);
    setActiveId((cur) => (cur === id ? (next[0]?.id ?? null) : cur));
  }, []);

  const removeAll = useCallback(
    async (ids: string[]) => {
      await deleteChats(ids);
      setActiveId(null);
      await reload();
    },
    [reload],
  );

  /** Closing the coach drops the chat nobody wrote in. */
  const discardEmpty = useCallback(async (id: string) => deleteChatIfEmpty(id), []);

  const addAttachment = useCallback(
    (a: CoachAttachment) =>
      activeId ? commit(activeId, (c) => ({ ...c, attachments: [...c.attachments, a] })) : create([a]),
    [activeId, commit, create],
  );
  const removeAttachment = useCallback(
    (index: number) => {
      // By content, not position: the stored list may have changed in another tab.
      const shown = chatsRef.current.find((c) => c.id === activeId)?.attachments[index];
      if (!activeId || !shown) return;
      const key = JSON.stringify(shown);
      void commit(activeId, (c) => {
        const at = c.attachments.findIndex((a) => JSON.stringify(a) === key);
        return { ...c, attachments: c.attachments.filter((_, i) => i !== at) };
      });
    },
    [activeId, commit],
  );

  const setWebSearch = useCallback(
    (on: boolean) => {
      if (activeId) void commit(activeId, (c) => ({ ...c, webSearch: on }));
    },
    [activeId, commit],
  );

  const history = (c: CoachChat) => c.messages.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, text: m.content }));

  const send = useCallback(
    async (text: string, opts: SendOptions) => {
      const q = text.trim();
      if (!q || busyId || !transport) return;
      const chat = active ?? (await create());
      const sentTo = chat.id;
      setError(null);
      const said = opts.display?.trim() || q;
      const withUser = await commit(
        sentTo,
        (c) => ({ ...c, messages: [...c.messages, { role: "user", content: said, at: Date.now() }] }),
        said,
      );
      if (!withUser) return;
      setBusyId(sentTo);
      const ctx = withUser.attachments.map(({ kind, label, context }) => ({ kind, label, context }));
      const ask = (question: string, hist: unknown, search = opts.webSearch === true): Promise<CoachReply> =>
        transport.askFull({
          question,
          context: ctx,
          intent: null,
          history: hist,
          chat: true,
          system: opts.system,
          webSearch: search || undefined,
        });
      try {
        const first = await ask(q, history({ ...withUser, messages: withUser.messages.slice(0, -1) }));
        let reply = { text: first.text.trim() || "…", sources: first.sources };
        let noAction = false;
        let route = opts.route(reply.text);
        if (repairDecision({ fenced: route.fenced, valid: route.valid, alreadyRepaired: false }) === "repair") {
          try {
            const second = await ask(repairPrompt(route.issues), [
              ...history({ ...withUser, messages: withUser.messages.slice(0, -1) }),
              { role: "user", text: q },
              { role: "assistant", text: reply.text.slice(0, 6000) },
            ], false);
            const text2 = second.text.trim();
            const route2 = opts.route(text2);
            if (repairDecision({ fenced: route2.fenced, valid: route2.valid, alreadyRepaired: true }) === "ok") {
              reply = { text: text2, sources: mergeSources(reply.sources, second.sources) };
              route = route2;
            } else noAction = true;
          } catch {
            noAction = true;
          }
        }
        await commit(sentTo, (c) => ({
          ...c,
          messages: [
            ...c.messages,
            {
              role: "assistant",
              content: reply.text,
              at: Date.now(),
              ...(route.skill ? { skill: route.skill.id } : {}),
              ...(reply.sources.length ? { sources: reply.sources } : {}),
              ...(noAction ? { noAction: true } : {}),
            },
          ],
        }), `${said}\n\n${reply.text}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : t("coach.fail"));
      } finally {
        setBusyId(null);
      }
    },
    [active, busyId, commit, create, t, transport],
  );

  /**
   * A reply pasted back from the user's own agent. `question` is what the user typed in the composer, if anything:
   * it is shown as their message; with none there is no user bubble. A chat that starts this way is titled from the reply.
   */
  const pasteReply = useCallback(
    async (text: string, question = "", skillId?: string) => {
      const chat = active ?? (await create());
      const q = question.trim();
      const tag = skillId ? { skill: skillId } : {};
      await commit(chat.id, (c) => ({
        ...c,
        messages: [
          ...c.messages,
          ...(q ? [{ role: "user" as const, content: q, at: Date.now() }] : []),
          { role: "assistant" as const, content: text, at: Date.now() + 1, ...tag },
        ],
      }), [q, text].filter(Boolean).join("\n\n"));
      setError(null);
    },
    [active, commit, create],
  );

  const agentPrompt = useCallback(
    (draft: string, system: string) =>
      buildAgentChatPrompt({
        system,
        question: draft,
        attachments: (active?.attachments ?? []).map(({ kind, label, context }) => ({ kind, label, context })),
        history: active ? history(active).map((h) => ({ role: h.role, text: h.text })) : [],
      }),
    [active],
  );

  return {
    ready,
    chats,
    active,
    activeId,
    setActiveId,
    busyId,
    error,
    create,
    rename,
    remove,
    removeAll,
    discardEmpty,
    lost,
    dismissLost: () => setLost(null),
    addAttachment,
    removeAttachment,
    send,
    pasteReply,
    agentPrompt,
    reload,
    setWebSearch,
  };
}
