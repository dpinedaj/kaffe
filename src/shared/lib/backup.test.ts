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
  type StorageLike,
} from "./backup";
import { idbClose, idbGetAll, idbPutMany } from "./idb";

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

    await idbPutMany("coachChats", [{ id: "a", title: "mine", messages: [] }, { id: "b", title: "B", messages: [] }], true);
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
      await expect(applyBackup(memory(), noChats.backup, "replace", () => skipped++)).resolves.toBeGreaterThan(0);
      expect(skipped).toBe(1);
    } finally {
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: real });
      await idbClose();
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
});
