import { stripBlocks } from "./skills/blocks";
import type { CoachSource } from "./skills/types";
import { idbAvailable, idbChange, idbDelete, idbDeleteMany, idbGet, idbGetAll, idbPut } from "../idb";

/** Where a snapshot came from. */
export type CoachAttachmentKind = "studio" | "overlay" | "library" | "live" | "brew";

/** Which part of the app a chat belongs to (each lists only its own). */
export type CoachArea = "roast" | "brew";

/** A frozen, already-capped text snapshot the coach reads. It does not follow later edits. */
export interface CoachAttachment {
  kind: CoachAttachmentKind;
  label: string;
  context: string;
}

export interface CoachMessage {
  role: "user" | "assistant";
  content: string;
  at: number;
  /** On a reply: the skill its block belonged to (read from the reply); absent for plain answers. */
  skill?: string;
  /** Links the model cited from a web search. */
  sources?: CoachSource[];
  /** A skill expected a block and the reply, even after one reformat request, had none valid. */
  noAction?: boolean;
}

export interface CoachChat {
  id: string;
  area: CoachArea;
  /** Empty until the first user message (then derived from it) or until renamed. */
  title: string;
  createdAt: number;
  updatedAt: number;
  attachments: CoachAttachment[];
  messages: CoachMessage[];
  /** "Search the web" switch for this chat (off unless turned on). */
  webSearch?: boolean;
}

export const TITLE_MAX = 48;
const memory = new Map<string, CoachChat>();
let useMemory = !idbAvailable();

/** True when chats could not go to IndexedDB: they live in memory and are lost on reload. The UI shows a warning. */
export const chatStoreIsMemoryOnly = () => useMemory;

/** First prose line of a reply, without markdown marks and blocks (titles a chat that starts with a pasted reply). */
export function firstProseLine(text: string): string {
  const line = stripBlocks(text)
    .split("\n")
    .map((l) => l.replace(/^[\s#>*_-]+/, "").replace(/[*_`]+/g, "").trim())
    .find(Boolean);
  return line ?? "";
}

export function autoTitle(messages: CoachMessage[]): string {
  const user = messages.find((m) => m.role === "user")?.content.replace(/\s+/g, " ").trim();
  const first =
    user ?? firstProseLine(messages.find((m) => m.role === "assistant")?.content ?? "").replace(/\s+/g, " ");
  return first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1).trimEnd()}…` : first;
}

async function guarded<T>(idb: () => Promise<T>, mem: () => T): Promise<T> {
  if (useMemory) return mem();
  try {
    return await idb();
  } catch {
    useMemory = true;
    return mem();
  }
}

export async function listChats(area?: CoachArea): Promise<CoachChat[]> {
  const all = await guarded(
    () => idbGetAll<CoachChat>("coachChats"),
    () => [...memory.values()],
  );
  return all.filter((c) => !area || (c.area ?? "roast") === area).sort((a, b) => b.updatedAt - a.updatedAt);
}

export const getChat = (id: string): Promise<CoachChat | undefined> =>
  guarded(
    () => idbGet<CoachChat>("coachChats", id),
    () => memory.get(id),
  );

const titled = (chat: CoachChat, updatedAt: number): CoachChat => ({ ...chat, title: chat.title || autoTitle(chat.messages), updatedAt });

/** Store a chat, filling in the title from the first user message when it has none. Returns what was stored. */
export async function saveChat(chat: CoachChat, now = Date.now()): Promise<CoachChat> {
  const saved = titled(chat, now);
  memory.set(saved.id, saved);
  await guarded(
    () => idbPut("coachChats", saved),
    () => undefined,
  );
  return saved;
}

export async function deleteChat(id: string): Promise<void> {
  memory.delete(id);
  await guarded(
    () => idbDelete("coachChats", id),
    () => undefined,
  );
}

/**
 * Change a chat as it is stored now (another tab may have written to it), in one transaction. Undefined when the
 * chat is gone: it is never written back. `known` is the caller's copy, used only when chats live in memory.
 */
export async function changeChat(
  id: string,
  change: (c: CoachChat) => CoachChat,
  known?: CoachChat,
  now: number | "keep" = Date.now(),
): Promise<CoachChat | undefined> {
  const apply = (c: CoachChat) => titled(change(c), now === "keep" ? c.updatedAt : now);
  const saved = await guarded(
    () => idbChange<CoachChat>("coachChats", id, apply),
    () => {
      const have = memory.get(id) ?? known;
      return have && apply(have);
    },
  );
  if (saved) memory.set(id, saved);
  else memory.delete(id);
  return saved;
}

/** Delete these chats only, not one another tab has added since they were listed. */
export async function deleteChats(ids: string[]): Promise<void> {
  ids.forEach((id) => memory.delete(id));
  await guarded(
    () => idbDeleteMany("coachChats", ids),
    () => undefined,
  );
}

/** Delete a chat nobody wrote in: one that has messages by now (from another tab) stays. */
export async function deleteChatIfEmpty(id: string): Promise<void> {
  await guarded(
    async () => void (await idbChange<CoachChat>("coachChats", id, (c) => (c.messages.length ? c : null))),
    () => undefined,
  );
  if (!memory.get(id)?.messages.length) memory.delete(id);
}

/** An empty title falls back to the title derived from the first message. */
export const renameChat = (id: string, title: string): Promise<CoachChat | undefined> =>
  changeChat(id, (c) => ({ ...c, title: title.trim().slice(0, 80) }), undefined, "keep");

let counter = 0;
const newId = () => `chat-${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Create and store a chat, optionally seeded with attachments and messages (Live hands over its thread this way). */
export async function newChat(
  attachments: CoachAttachment[] = [],
  messages: CoachMessage[] = [],
  area: CoachArea = "roast",
  now = Date.now(),
): Promise<CoachChat> {
  return saveChat({ id: newId(), area, title: "", createdAt: now, updatedAt: now, attachments, messages }, now);
}
