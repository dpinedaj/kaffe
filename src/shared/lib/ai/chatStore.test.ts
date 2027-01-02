import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { IDB_STORES, idbGetAll } from "../idb";
import {
  autoTitle,
  chatStoreIsMemoryOnly,
  deleteChats,
  changeChat,
  deleteChat,
  deleteChatIfEmpty,
  getChat,
  listChats,
  newChat,
  renameChat,
  saveChat,
  type CoachChat,
} from "./chatStore";

const att = { kind: "studio" as const, label: "Generate: X", context: "{}" };

const deleteEvery = async () => deleteChats((await listChats()).map((c) => c.id));

beforeEach(async () => {
  await deleteEvery();
});

describe("chatStore (IndexedDB)", () => {
  it("is backed by IndexedDB here and registers the store", async () => {
    expect(chatStoreIsMemoryOnly()).toBe(false);
    expect(IDB_STORES).toContain("coachChats");
    const c = await newChat([att]);
    expect(await idbGetAll("coachChats")).toHaveLength(1);
    expect((await getChat(c.id))?.attachments).toEqual([att]);
  });

  it("lists newest first and auto-titles from the first user message", async () => {
    const a = await newChat([], [], "roast", 1000);
    const b = await newChat([], [], "roast", 2000);
    await saveChat({ ...a, messages: [{ role: "user", content: "Why  is my\nmaillard slow?", at: 1 }] }, 3000);
    const list = await listChats();
    expect(list.map((c) => c.id)).toEqual([a.id, b.id]);
    expect(list[0].title).toBe("Why is my maillard slow?");
  });

  it("caps titles at 48 characters", () => {
    const t = autoTitle([{ role: "user", content: "x".repeat(200), at: 1 }]);
    expect(t.length).toBeLessThanOrEqual(48);
    expect(t.endsWith("…")).toBe(true);
  });

  it("renames, keeps the order, and falls back to the auto title when emptied", async () => {
    const c = await saveChat({ ...(await newChat()), messages: [{ role: "user", content: "hello", at: 1 }] });
    expect((await renameChat(c.id, "  Washed Huila  "))?.title).toBe("Washed Huila");
    expect((await renameChat(c.id, "   "))?.title).toBe("hello");
    expect(await renameChat("nope", "x")).toBeUndefined();
  });

  it("deletes one and all", async () => {
    const a = await newChat();
    await newChat();
    await deleteChat(a.id);
    expect(await listChats()).toHaveLength(1);
    await deleteEvery();
    expect(await listChats()).toHaveLength(0);
  });

  it("lists only the asked area, and old chats without an area count as roast", async () => {
    await newChat([], [], "brew");
    await newChat([], [], "roast");
    expect(await listChats("brew")).toHaveLength(1);
    expect(await listChats("roast")).toHaveLength(1);
    expect(await listChats()).toHaveLength(2);
  });
});

describe("titles of pasted replies", () => {
  it("uses the first prose line when there is no user message", () => {
    const reply = "## **Sweeter V60**\nMore later.\n```kaffe-recipe\n{\"v\":1}\n```";
    expect(autoTitle([{ role: "assistant", content: reply, at: 1 }])).toBe("Sweeter V60");
    expect(autoTitle([{ role: "assistant", content: "```kaffe-check\n{}\n```", at: 1 }])).toBe("");
  });
  it("still prefers what the user asked", () => {
    expect(autoTitle([{ role: "assistant", content: "Reply", at: 1 }, { role: "user", content: "My question", at: 2 }])).toBe("My question");
  });
});

describe("a chat used in two tabs", () => {
  const say = (content: string) => (c: CoachChat) => ({ ...c, messages: [...c.messages, { role: "user" as const, content, at: 1 }] });
  const contents = async (id: string) => (await getChat(id))?.messages.map((m) => m.content);

  it("adds to the stored chat, keeping what the other tab added", async () => {
    const seen = await newChat();
    await Promise.all([changeChat(seen.id, say("one"), seen), changeChat(seen.id, say("two"), seen)]);
    expect(await contents(seen.id)).toEqual(["one", "two"]);
  });

  it("never writes back a deleted chat", async () => {
    const seen = await newChat();
    await deleteChat(seen.id);
    expect(await changeChat(seen.id, say("late"), seen)).toBeUndefined();
    expect(await renameChat(seen.id, "Back")).toBeUndefined();
    expect(await listChats()).toHaveLength(0);
  });

  it("deletes only the chats listed, and an empty chat only while it is empty", async () => {
    const counted = await newChat();
    const later = await newChat();
    await deleteChats([counted.id]);
    await changeChat(later.id, say("written elsewhere"));
    await deleteChatIfEmpty(later.id);
    expect((await listChats()).map((c) => c.id)).toEqual([later.id]);
    const empty = await newChat();
    await deleteChatIfEmpty(empty.id);
    expect(await getChat(empty.id)).toBeUndefined();
  });
});
