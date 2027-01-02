import "fake-indexeddb/auto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BACKUP_EXCLUDED,
  BACKUP_KEYS,
  BACKUP_VERSION,
  applyBackup,
  BackupRestoreError,
  MAX_BACKUP_BYTES,
  backupFileName,
  buildBackup,
  readIdbSection,
  countBackup,
  parseBackup,
  serializeBackup,
  shareFileName,
  type StorageLike,
} from "./backup";
import { idbClose, idbGetAll, idbPutMany, idbPut, idbUpdate } from "./idb";

function memory(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k)! : null),
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
  };
}

const profile = (id: string, extra: object = {}) => ({
  id,
  name: id,
  favorite: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  kproText: "profile_short_name:X",
  intent: {},
  curveName: "c",
  ...extra,
});

const sample = () =>
  memory({
    "kaffe.library.v1": JSON.stringify([profile("p1", { notes: "bright", favorite: true, roastedOn: "2026-01-02" })]),
    "kaffe.coffees.v1": JSON.stringify([{ id: "c1", name: "Huila" }]),
    "kaffe.taste.v1": JSON.stringify([{ lot: "a", at: "2026-01-01T00:00:00Z", method: "v60", balance: "b", strength: "s" }]),
    "kaffe.grinderOffset.v1": JSON.stringify({ comandante: 2 }),
    "kaffe.grinder": "comandante",
    "kaffe.locale": "es",
    "kaffe.ai.byok.v1": JSON.stringify({ key: "sk-secret" }),
  });

describe("backup", () => {
  it("covers every kaffe.* storage key used in src", () => {
    const known = new Set([...BACKUP_KEYS.map((k) => k.key), ...BACKUP_EXCLUDED]);
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !p.includes("/i18n/")) {
          for (const m of readFileSync(p, "utf8").matchAll(/["'`](kaffe\.[A-Za-z0-9.-]+)["'`]/g)) found.add(m[1]);
        }
      }
    };
    walk(join(__dirname, "..", ".."));
    expect([...found].filter((k) => !known.has(k))).toEqual([]);
  });

  it("round-trips through a file and never exports the API key", async () => {
    const text = serializeBackup(buildBackup(sample()));
    expect(text).not.toContain("sk-secret");
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const target = memory();
    await applyBackup(target, parsed.backup, "replace");
    expect(JSON.parse(target.getItem("kaffe.library.v1")!)[0]).toMatchObject({ notes: "bright", favorite: true, roastedOn: "2026-01-02" });
    expect(target.getItem("kaffe.grinder")).toBe("comandante");
    expect(target.getItem("kaffe.locale")).toBe("es");
    expect(JSON.parse(target.getItem("kaffe.grinderOffset.v1")!)).toEqual({ comandante: 2 });
    expect(target.getItem("kaffe.ai.byok.v1")).toBeNull();
    expect(countBackup(parsed.backup)).toMatchObject({ library: 1, coffees: 1, tasteLog: 1 });
  });

  it("replace clears what the file does not have; merge keeps existing and adds new", async () => {
    const parsed = parseBackup(serializeBackup(buildBackup(sample())));
    if (!parsed.ok) throw new Error("parse");
    const replaced = memory({ "kaffe.coffees.v1": JSON.stringify([{ id: "old" }]), "kaffe.journal.v1": "[1]" });
    await applyBackup(replaced, parsed.backup, "replace");
    expect(replaced.getItem("kaffe.journal.v1")).toBeNull();
    expect(JSON.parse(replaced.getItem("kaffe.coffees.v1")!)).toEqual([{ id: "c1", name: "Huila" }]);

    const merged = memory({
      "kaffe.coffees.v1": JSON.stringify([{ id: "c1", name: "Mine" }, { id: "c2", name: "New" }]),
      "kaffe.locale": "en",
      "kaffe.grinderOffset.v1": JSON.stringify({ comandante: 5, other: 1 }),
    });
    await applyBackup(merged, parsed.backup, "merge");
    expect(JSON.parse(merged.getItem("kaffe.coffees.v1")!).map((c: { name: string }) => c.name)).toEqual(["Mine", "New"]);
    expect(merged.getItem("kaffe.locale")).toBe("en");
    expect(JSON.parse(merged.getItem("kaffe.grinderOffset.v1")!)).toEqual({ comandante: 5, other: 1 });
    expect(JSON.parse(merged.getItem("kaffe.library.v1")!)).toHaveLength(1);
    await applyBackup(merged, parsed.backup, "merge");
    expect(JSON.parse(merged.getItem("kaffe.taste.v1")!)).toHaveLength(1);
  });

  it("rejects bad files", () => {
    expect(parseBackup("not json")).toEqual({ ok: false, error: "notJson" });
    expect(parseBackup("[]")).toEqual({ ok: false, error: "notBackup" });
    expect(parseBackup(JSON.stringify({ kind: "other", version: 1, data: {} }))).toEqual({ ok: false, error: "notBackup" });
    expect(parseBackup(JSON.stringify({ kind: "kaffe.backup", version: BACKUP_VERSION + 1, data: { "kaffe.grinder": "x" } }))).toEqual({
      ok: false,
      error: "newer",
    });
    expect(parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.ai.byok.v1": "x", "evil": 1 } }))).toEqual({
      ok: false,
      error: "empty",
    });
  });

  it("drops malformed entries and ignores unknown keys", () => {
    const text = JSON.stringify({
      kind: "kaffe.backup",
      version: 1,
      data: {
        "kaffe.library.v1": [profile("ok"), { id: "no-kpro" }, "junk", { name: "no id", kproText: "x" }],
        "kaffe.coffees.v1": "not a list",
        "kaffe.grinder": 42,
        "kaffe.something.else": 1,
      },
    });
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(Object.keys(parsed.backup.data)).toEqual(["kaffe.library.v1"]);
    expect(parsed.backup.data["kaffe.library.v1"]).toHaveLength(1);
    expect(parsed.ignored).toBe(3);
  });

  it("names the file by local date", () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe("kaffe-backup-2026-01-05.json");
  });

  it("round-trips real log entries: journal (no id), coffees, tastes, extractions, library, green, cupping, sessions", async () => {
    const journal = { at: "2026-12-09T08:00:00Z", lot: "coffee:c1", method: "v60", recipe: "V60", doseG: 15, waterG: 250, ratio: 16.7, grind: "medium", timeS: 165 };
    const store = memory({
      "kaffe.journal.v1": JSON.stringify([journal]),
      "kaffe.coffees.v1": JSON.stringify([{ id: "c1", name: "Huila", bag: {}, createdAt: "2026-01-01" }]),
      "kaffe.taste.v1": JSON.stringify([{ at: "2026-12-09T08:01:00Z", lot: "coffee:c1", method: "v60", balance: "balanced", strength: "right" }]),
      "kaffe.extract.v1": JSON.stringify([{ at: "2026-12-09", method: "v60", tds: 1.4, ey: 20 }]),
      "kaffe.library.v1": JSON.stringify([profile("p1")]),
      "kaffe.green.v1": JSON.stringify([{ id: "g1" }]),
      "kaffe.cupping.v1": JSON.stringify([{ id: "k1" }]),
      "kaffe.listenSessions": JSON.stringify([{ id: "s1" }]),
      "kaffe.brew.mine.v1": JSON.stringify([{ id: "m1" }]),
    });
    const parsed = parseBackup(serializeBackup(buildBackup(store)));
    if (!parsed.ok) throw new Error("parse");
    expect(parsed.ignored).toBe(0);
    expect(countBackup(parsed.backup)).toMatchObject({ journal: 1, coffees: 1, tasteLog: 1, library: 1, green: 1, cupping: 1, recipes: 1 });
    const target = memory({ "kaffe.journal.v1": JSON.stringify([journal]) });
    await applyBackup(target, parsed.backup, "merge");
    expect(JSON.parse(target.getItem("kaffe.journal.v1")!)).toHaveLength(1);
    await applyBackup(target, parsed.backup, "replace");
    expect(JSON.parse(target.getItem("kaffe.journal.v1")!)).toEqual([journal]);
    expect(JSON.parse(target.getItem("kaffe.extract.v1")!)).toHaveLength(1);
    expect(JSON.parse(target.getItem("kaffe.listenSessions")!)).toEqual([{ id: "s1" }]);
  });

  it("journal entries merge on lot + time + method", async () => {
    const e = { at: "2026-12-09T08:00:00Z", lot: "coffee:c1", method: "v60" };
    const incoming = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.journal.v1": [e, { ...e, method: "aeropress" }, { ...e, at: "2026-12-10T08:00:00Z" }] } }));
    if (!incoming.ok) throw new Error("parse");
    const target = memory({ "kaffe.journal.v1": JSON.stringify([e]) });
    await applyBackup(target, incoming.backup, "merge");
    expect(JSON.parse(target.getItem("kaffe.journal.v1")!)).toHaveLength(3);
  });

  it("a failed write rolls everything back and throws; replace never half-wipes", async () => {
    const parsed = parseBackup(serializeBackup(buildBackup(sample())));
    if (!parsed.ok) throw new Error("parse");
    const store = memory({ "kaffe.journal.v1": "[1]", "kaffe.coffees.v1": JSON.stringify([{ id: "old" }]), "kaffe.locale": "en" });
    const before = new Map(store.data);
    let writes = 0;
    const flaky = { ...store, setItem: (k: string, v: string) => (++writes === 3 ? (() => { throw new Error("QuotaExceededError"); })() : store.setItem(k, v)) };
    await expect(applyBackup(flaky, parsed.backup, "replace")).rejects.toThrow(BackupRestoreError);
    expect(store.data).toEqual(before);
  });

  it("puts every list back when storage is full, also one that had become shorter", async () => {
    const long = JSON.stringify([{ id: "a", name: "x".repeat(200) }]);
    const store = memory({ "kaffe.library.v1": "[]", "kaffe.coffees.v1": long });
    const before = new Map(store.data);
    const size = () => [...store.data.values()].join("").length;
    const room = size() + 50;
    const full: StorageLike = {
      ...store,
      setItem: (k, v) => {
        if (k === "kaffe.journal.v1" || size() - (store.getItem(k)?.length ?? 0) + v.length > room) throw new Error("QuotaExceededError");
        store.setItem(k, v);
      },
    };
    const data = { "kaffe.coffees.v1": [], "kaffe.library.v1": [{ id: "b", name: "y".repeat(200) }], "kaffe.journal.v1": [] };
    const backup = { kind: "kaffe.backup", version: 1, data } as unknown as Parameters<typeof applyBackup>[1];
    await expect(applyBackup(full, backup, "replace")).rejects.toThrow(BackupRestoreError);
    expect(store.data).toEqual(before);
  });

  it("leaves the store as it was when a write throws after the clear", async () => {
    await idbClose();
    await idbPutMany("coachChats", [{ id: "mine" }], true);
    // A record without an id makes put() itself throw.
    await expect(idbPutMany("coachChats", [{ id: "first" }, {}], true)).rejects.toThrow();
    expect(await idbGetAll("coachChats")).toEqual([{ id: "mine" }]);
  });

  it("backs up and restores Coach chats from IndexedDB, merging by id", async () => {
    await idbClose();
    await idbPutMany("coachChats", [
      { id: "a", area: "roast", title: "A", createdAt: 1, updatedAt: 2, attachments: [{ kind: "studio", label: "L", context: "{}" }], messages: [{ role: "user", content: "hi", at: 1 }] },
    ], true);
    const idb = await readIdbSection();
    const text = serializeBackup(buildBackup(sample(), new Date(), idb));
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("parse");
    expect(countBackup(parsed.backup).chats).toBe(1);

    await idbPutMany("coachChats", [{ id: "a", title: "mine", updatedAt: 3, messages: [] }, { id: "b", title: "B", messages: [] }], true);
    await applyBackup(memory(), parsed.backup, "merge");
    const merged = await idbGetAll<{ id: string; title: string }>("coachChats");
    expect(merged.map((c) => c.id).sort()).toEqual(["a", "b"]);
    expect(merged.find((c) => c.id === "a")!.title).toBe("mine");

    await applyBackup(memory(), parsed.backup, "replace");
    expect((await idbGetAll<{ id: string }>("coachChats")).map((c) => c.id)).toEqual(["a"]);
  });

  it("keeps a reply's skill, sources and no-action note, and the chat's web search, through a backup", async () => {
    await idbClose();
    await idbPutMany("coachChats", [
      {
        id: "w", area: "brew", title: "W", createdAt: 1, updatedAt: 2, webSearch: true, attachments: [],
        messages: [
          { role: "user", content: "q", at: 1 },
          { role: "assistant", content: "r", at: 2, skill: "research", sources: [{ title: "S", url: "https://e.com" }, { title: "x", url: "javascript:1" }], noAction: true },
          { role: "assistant", content: "r2", at: 3, skill: "made-up" },
        ],
      },
    ], true);
    const idb = await readIdbSection();
    const chat = idb!.coachChats![0] as { webSearch: boolean; messages: Record<string, unknown>[] };
    expect(chat.webSearch).toBe(true);
    expect(chat.messages[1]).toMatchObject({ skill: "research", sources: [{ title: "S", url: "https://e.com/" }], noAction: true });
    expect(chat.messages[2].skill).toBeUndefined();
  });

  it("a broken IndexedDB skips the chats but keeps the rest of the restore", async () => {
    await idbClose();
    await idbPutMany("coachChats", [{ id: "c", area: "roast", title: "C", createdAt: 1, updatedAt: 1, attachments: [], messages: [] }], true);
    const parsed = parseBackup(serializeBackup(buildBackup(sample(), new Date(), await readIdbSection())));
    if (!parsed.ok) throw new Error("parse");
    const real = globalThis.indexedDB;
    await idbClose();
    // Present but failing, as in some private windows.
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: { open: () => { throw new Error("blocked"); } } });
    try {
      const store = memory();
      let skipped = 0;
      await applyBackup(store, parsed.backup, "replace", () => skipped++);
      expect(skipped).toBe(1);
      expect(store.data.size).toBeGreaterThan(0);
      // Replace with no chats in the file never fails because of IndexedDB.
      const noChats = parseBackup(serializeBackup(buildBackup(sample())));
      if (!noChats.ok) throw new Error("parse");
      await expect(applyBackup(memory(), noChats.backup, "replace", () => skipped++)).resolves.toMatchObject({ written: expect.any(Number) });
      expect(skipped).toBe(1);
    } finally {
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: real });
      await idbClose();
    }
  });

  const chat = (id: string) => ({ id, area: "roast", title: id, createdAt: 1, updatedAt: 1, attachments: [], messages: [] });
  const ids = async () => (await idbGetAll<{ id: string }>("coachChats")).map((c) => c.id);

  it("tells a failed chat read from no chats, and marks the file", async () => {
    await idbClose();
    await idbPutMany("coachChats", [], true);
    expect(await readIdbSection()).toBeUndefined();

    const real = globalThis.indexedDB;
    await idbClose();
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: { open: () => { throw new Error("blocked"); } } });
    try {
      const idb = await readIdbSection();
      expect(idb).toEqual({ unreadable: true });
      const file = JSON.parse(serializeBackup(buildBackup(sample(), new Date(), idb)));
      expect(file).toMatchObject({ version: 1, chatsMissing: true });
      expect(file.idb).toBeUndefined();
      // The rest of the file is still made.
      expect(Object.keys(file.data).length).toBeGreaterThan(0);

      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
      expect(await readIdbSection()).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: real });
      await idbClose();
    }
  });

  it("a merge keeps a chat saved while it was reading", async () => {
    await idbClose();
    await idbPutMany("coachChats", [chat("mine")], true);
    const parsed = parseBackup(serializeBackup(buildBackup(sample(), new Date(), { coachChats: [chat("theirs")] })));
    if (!parsed.ok) throw new Error("parse");
    const merge = applyBackup(memory(), parsed.backup, "merge");
    // Another tab's save, started after the merge was.
    await Promise.all([merge, idbPut("coachChats", chat("other"))]);
    expect((await ids()).sort()).toEqual(["mine", "other", "theirs"]);
  });

  it("a merge that cannot write a chat leaves the store as it was", async () => {
    await idbClose();
    await idbPutMany("coachChats", [chat("mine")], true);
    await expect(idbUpdate("coachChats", () => [chat("new"), { title: "no id" }])).rejects.toThrow();
    expect(await ids()).toEqual(["mine"]);
  });

  it("Replace keeps this device's chats for a marked file, and removes them for an unmarked one", async () => {
    await idbClose();
    for (const [idb, left] of [[{ unreadable: true }, ["mine"]], [undefined, []]] as const) {
      await idbPutMany("coachChats", [chat("mine")], true);
      const parsed = parseBackup(serializeBackup(buildBackup(sample(), new Date(), idb)));
      if (!parsed.ok) throw new Error("parse");
      expect(!!parsed.backup.chatsMissing).toBe(!!idb);
      let skipped = 0;
      await applyBackup(memory(), parsed.backup, "replace", () => skipped++);
      expect(await ids()).toEqual(left);
      expect(skipped).toBe(0);
    }
  });

  it("drops malformed chats and old files without an idb section still parse", () => {
    const parsed = parseBackup(
      JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.grinder": "x" }, idb: { coachChats: [{ id: "ok", messages: [{ role: "user", content: "q", at: 1 }, { role: "bot", content: "x" }] }, { nope: 1 }, "str"] } }),
    );
    if (!parsed.ok) throw new Error("parse");
    expect(parsed.ignored).toBe(2);
    const chats = parsed.backup.idb!.coachChats as { id: string; area: string; messages: unknown[] }[];
    expect(chats).toHaveLength(1);
    expect(chats[0]).toMatchObject({ id: "ok", area: "roast" });
    expect(chats[0].messages).toHaveLength(1);
    const old = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.grinder": "x" } }));
    expect(old.ok && old.backup.idb).toBeFalsy();
  });

  it("a backup with only chats is not empty", () => {
    const p = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: {}, idb: { coachChats: [{ id: "x", messages: [] }] } }));
    expect(p.ok).toBe(true);
  });

  it("the size cap is 5 MB and parseBackup refuses longer text", () => {
    expect(MAX_BACKUP_BYTES).toBe(5 * 1024 * 1024);
    expect(parseBackup(" ".repeat(MAX_BACKUP_BYTES + 1))).toEqual({ ok: false, error: "tooBig" });
  });

  function incoming(data: Record<string, unknown>) {
    const p = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data }));
    if (!p.ok) throw new Error("parse");
    return p.backup;
  }

  it("edit time wins: newer incoming item replaces the current one", async () => {
    const cur = { id: "c1", name: "Old", updatedAt: "2026-01-01T00:00:00Z" };
    const inc = { id: "c1", name: "New", updatedAt: "2026-01-02T00:00:00Z" };
    const store = memory({ "kaffe.coffees.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.coffees.v1": [inc] }), "merge");
    expect(JSON.parse(store.getItem("kaffe.coffees.v1")!)).toEqual([inc]);
  });

  it("an older incoming item does not replace the current one", async () => {
    const cur = { id: "c1", name: "Current", updatedAt: "2026-01-02T00:00:00Z" };
    const inc = { id: "c1", name: "Older", updatedAt: "2026-01-01T00:00:00Z" };
    const store = memory({ "kaffe.coffees.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.coffees.v1": [inc] }), "merge");
    expect(JSON.parse(store.getItem("kaffe.coffees.v1")!)).toEqual([cur]);
  });

  it("the same edit time keeps the current copy (deterministic tie)", async () => {
    const cur = { id: "c1", name: "Current", updatedAt: "2026-01-01T00:00:00Z" };
    const inc = { id: "c1", name: "Other", updatedAt: "2026-01-01T00:00:00Z" };
    const store = memory({ "kaffe.coffees.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.coffees.v1": [inc] }), "merge");
    await applyBackup(store, incoming({ "kaffe.coffees.v1": [inc] }), "merge");
    expect(JSON.parse(store.getItem("kaffe.coffees.v1")!)).toEqual([cur]);
  });

  it("library profiles merge roasts from both sides, keeping every roast id", async () => {
    const cur = { id: "p1", name: "P1", updatedAt: "2026-01-01T00:00:00Z", kproText: "profile_short_name:X", roasts: [{ id: "r1", at: "2026-01-01T00:00:00Z" }] };
    const inc = { id: "p1", name: "P1 edited", updatedAt: "2026-01-02T00:00:00Z", kproText: "profile_short_name:X", roasts: [{ id: "r2", at: "2026-01-02T00:00:00Z" }] };
    const store = memory({ "kaffe.library.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.library.v1": [inc] }), "merge");
    const got = JSON.parse(store.getItem("kaffe.library.v1")!);
    expect(got).toHaveLength(1);
    expect(got[0].name).toBe("P1 edited"); // newer profile wins on fields
    expect(got[0].roasts.map((r: { id: string }) => r.id).sort()).toEqual(["r1", "r2"]); // both roasts kept
  });

  it("the same library roast id keeps the newest mark", async () => {
    const cur = { id: "p1", name: "P1", kproText: "profile_short_name:X", roasts: [{ id: "r1", at: "2026-01-01T00:00:00Z" }] };
    const inc = { id: "p1", name: "P1", kproText: "profile_short_name:X", roasts: [{ id: "r1", at: "2026-01-03T00:00:00Z" }] };
    const store = memory({ "kaffe.library.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.library.v1": [inc] }), "merge");
    const got = JSON.parse(store.getItem("kaffe.library.v1")!);
    expect(got[0].roasts).toEqual([{ id: "r1", at: "2026-01-03T00:00:00Z" }]);
  });

  it("library roasts cap at MAX_ROAST_RECORDS keeping the newest", async () => {
    const roasts = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}`, at: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z` }));
    const cur = { id: "p1", name: "P1", kproText: "profile_short_name:X", roasts };
    const store = memory({ "kaffe.library.v1": JSON.stringify([cur]) });
    await applyBackup(store, incoming({ "kaffe.library.v1": [] }), "merge");
    const got = JSON.parse(store.getItem("kaffe.library.v1")!);
    expect(got[0].roasts).toHaveLength(20);
    expect(got[0].roasts[0].id).toBe("r5"); // oldest five dropped
    expect(got[0].roasts[19].id).toBe("r24");
  });

  it("coach chats merge by edit time, keeping ids on both sides", async () => {
    await idbClose();
    await idbPutMany("coachChats", [{ id: "a", area: "roast", title: "mine", updatedAt: 1, attachments: [], messages: [] }], true);
    const inc = { id: "a", area: "roast", title: "theirs", updatedAt: 2, attachments: [], messages: [] };
    const store = memory({ "kaffe.locale": "en" });
    await applyBackup(store, incoming({ "kaffe.locale": "en" }), "merge"); // no chats in file -> nothing changes
    await idbPutMany("coachChats", [{ id: "b", area: "roast", title: "local", updatedAt: 1, attachments: [], messages: [] }], true);
    const rawBackup = parseBackup(JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.locale": "en" }, idb: { coachChats: [inc] } }));
    if (!rawBackup.ok) throw new Error("parse");
    await applyBackup(store, rawBackup.backup, "merge");
    const merged = await idbGetAll<{ id: string; title: string }>("coachChats");
    expect(merged.map((c) => c.id).sort()).toEqual(["a", "b"]);
    expect(merged.find((c) => c.id === "a")!.title).toBe("theirs"); // newer edit won
    await idbClose();
  });

  it("merge mode never touches settings", async () => {
    const store = memory({ "kaffe.locale": "es", "kaffe.mode": "roast" });
    await applyBackup(store, incoming({ "kaffe.locale": "en", "kaffe.mode": "brew" }), "merge");
    expect(store.getItem("kaffe.locale")).toBe("es");
    expect(store.getItem("kaffe.mode")).toBe("roast");
  });

  it("merging the same backup twice changes nothing (idempotent)", async () => {
    const cur = { id: "c1", name: "N", updatedAt: "2026-01-01T00:00:00Z" };
    const store = memory({ "kaffe.coffees.v1": JSON.stringify([cur]) });
    const backup = incoming({ "kaffe.coffees.v1": [cur] });
    await applyBackup(store, backup, "merge");
    const first = store.getItem("kaffe.coffees.v1");
    await applyBackup(store, backup, "merge");
    expect(store.getItem("kaffe.coffees.v1")).toBe(first);
  });

  it("shareFileName ends in .txt so the share sheet accepts it", () => {
    expect(shareFileName(new Date(2026, 0, 5))).toBe("kaffe-backup-2026-01-05.txt");
  });
});

describe("grinder corrections across versions", () => {
  const V2 = "kaffe.grinderCorrection.v2";
  const mine = JSON.stringify({ m: { d: 5 } });
  /** A file as version 1.9.0 wrote it: offsets only. */
  const old = () =>
    JSON.stringify({
      kind: "kaffe.backup",
      version: 1,
      data: {
        "kaffe.grinderOffset.v1": { m: 3 },
        "kaffe.journal.v1": [{ lot: "a", at: "2026-01-01T00:00:00Z", method: "v60", grinderId: "m", setting: 3, modelAt: 2.85 }],
      },
    });
  const load = async (storage: StorageLike, text: string, mode: "merge" | "replace") => {
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    return applyBackup(storage, parsed.backup, mode);
  };

  it("an old file, replaced or merged, leaves this device's newer correction", async () => {
    for (const mode of ["replace", "merge"] as const) {
      const device = memory({ [V2]: mine });
      await load(device, old(), mode);
      expect(device.getItem(V2), mode).toBe(mine);
    }
  });

  it("a new file carries corrections to another device on replace", async () => {
    const device = memory({ [V2]: JSON.stringify({ m: { d: -1 } }) });
    await load(device, serializeBackup(buildBackup(memory({ [V2]: mine }))), "replace");
    expect(device.getItem(V2)).toBe(mine);
  });

  it("merging keeps dial numbers of one counting together, whichever side is newer", async () => {
    const now = { lot: "a", at: "2026-01-01T00:00:00Z", method: "v60", grinderId: "m", setting: 30, modelAt: 29, grindModel: 1 };
    const K = "kaffe.journal.v1";
    const device = memory({ [K]: JSON.stringify([now]) });
    const report = await load(device, old(), "merge");
    expect(JSON.parse(device.getItem(K)!)).toEqual([now]);
    expect(report.keptUndated.journal).toBe(0);

    // The old copy is on the device and the file is the newer one.
    const behind = memory({ [K]: JSON.stringify([JSON.parse(old()).data[K][0]]) });
    await load(behind, serializeBackup(buildBackup(memory({ [K]: JSON.stringify([now]) }))), "merge");
    expect(JSON.parse(behind.getItem(K)!)).toEqual([now]);
  });
});

describe("a reading left behind", () => {
  const K = "kaffe.journal.v1";
  const entry = (extra: object) => ({ lot: "a", at: "2026-01-01T00:00:00Z", method: "v60", ...extra });
  const T1 = "2026-02-01T00:00:00Z";
  const T2 = "2026-03-01T00:00:00Z";
  const merge = async (mine: object, theirs: object) => {
    const device = memory({ [K]: JSON.stringify([entry(mine)]) });
    const parsed = parseBackup(serializeBackup(buildBackup(memory({ [K]: JSON.stringify([entry(theirs)]) }))));
    if (!parsed.ok) throw new Error(parsed.error);
    const report = await applyBackup(device, parsed.backup, "merge");
    return { count: report.keptUndated.journal, kept: JSON.parse(device.getItem(K)!)[0] };
  };

  for (const [part, time] of [["taste", "tasteAt"], ["extract", "extractAt"]]) {
    it(`counts a ${part} only this device dated, and keeps this device's`, async () => {
      const r = await merge({ [part]: "mine", [time]: T1 }, { [part]: "theirs" });
      expect(r.count).toBe(1);
      expect(r.kept[part]).toBe("mine");
    });

    it(`does not count a ${part} settled by a save time, or an equal one`, async () => {
      expect((await merge({ [part]: "mine" }, { [part]: "theirs", [time]: T1 })).count).toBe(0);
      expect((await merge({ [part]: "mine", [time]: T2 }, { [part]: "theirs", [time]: T1 })).count).toBe(0);
      expect((await merge({ [part]: "mine", [time]: T1 }, { [part]: "theirs", [time]: T2 })).count).toBe(0);
      expect((await merge({ [part]: "same", [time]: T1 }, { [part]: "same" })).count).toBe(0);
    });
  }

  it("counts an entry once when both its taste and its reading differ", async () => {
    const r = await merge({ taste: "a", tasteAt: T1, extract: "b", extractAt: T1 }, { taste: "c", extract: "d" });
    expect(r.count).toBe(1);
  });
});
