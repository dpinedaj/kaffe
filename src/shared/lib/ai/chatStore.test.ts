import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { IDB_STORES, idbGetAll } from "../idb";
import {
  autoTitle,
  chatStoreIsMemoryOnly,
  deleteAllChats,
  deleteChat,
  getChat,
  listChats,
  newChat,
  renameChat,
  saveChat,
} from "./chatStore";

const att = { kind: "studio" as const, label: "Generate: X", context: "{}" };

beforeEach(async () => {
  await deleteAllChats();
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
    await deleteAllChats();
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
