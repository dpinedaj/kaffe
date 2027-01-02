import { describe, expect, it } from "vitest";
import { changeChat, chatStoreIsMemoryOnly, deleteChat, deleteChats, listChats, newChat } from "./chatStore";

// No fake IndexedDB here: a private window without it.
describe("chatStore without IndexedDB", () => {
  it("keeps, changes and deletes chats in memory", async () => {
    expect(chatStoreIsMemoryOnly()).toBe(true);
    const a = await newChat();
    const b = await newChat();
    await changeChat(a.id, (c) => ({ ...c, messages: [{ role: "user", content: "kept", at: 1 }] }), a);
    expect((await listChats()).find((c) => c.id === a.id)?.messages[0].content).toBe("kept");
    await deleteChats([a.id]);
    await deleteChat(b.id);
    expect(await listChats()).toEqual([]);
  });
});
